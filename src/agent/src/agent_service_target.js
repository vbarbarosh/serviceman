const agent_doors_state = require('./agent_doors_state');
const agent_engine_read = require('./agent_engine_read');
const agent_program_kept = require('./agent_program_kept');
const agent_program_ready = require('./agent_program_ready');
const agent_program_start = require('./agent_program_start');
const agent_shell = require('./agent_shell');
const compose_port_container = require('../../helpers/compose_port_container');
const container_fits = require('../../helpers/container_fits');
const container_from_inspect = require('../../helpers/container_from_inspect');
const env_from_engine = require('../../helpers/env_from_engine');
const http = require('http');
const link_send_message = require('../../helpers/link_send_message');
const timers = require('timers/promises');

// How long the port docker gave a container is taken on trust before it is asked again. A
// container made again gets another one; a connection that fails forgets it at once.
const KNOWN_MS = 15000;
// How long a container that was asleep is given to start answering
const WAKE_MS = 60000;
const WAKE_STEP_MS = 250;
// How long one of those asks may take
const ASK_MS = 2000;

const known = {};
// The services that listened since serviceman last started or stopped them here, by the same key
const listening = new Set();
// The services being started by this door now, by name: the start each request waits on
const waking = {};

// Where a service answers, for this machine's door: {host, port}, with `peer` when it is another
// machine's and has to be asked through that machine's agent — or null where this machine
// cannot reach it on its own, and serviceman has to carry the request.
//
// A service on this machine is found the way it is now, not the way it was written down: the
// port docker gave its container is asked of docker, and a container that is stopped is started
// here — which is what wakes a sleeping service with serviceman away. A container that does not
// exist is serviceman's to make, and so is one its service has changed since (is_as_now). A program
// that sleeps is started again from the start this agent kept of it (program_target). A docker service
// kept as a folder is found and woken by compose in that folder (compose_target).
async function agent_service_target(table, name, options)
{
    const where = (table === null) ? undefined : table.services[name];
    if ((where === undefined) || (where.machine === null)) {
        return null;
    }
    if (where.machine !== table.self) {
        const peer = table.peers[where.machine];
        if ((peer === undefined) || (peer.addresses.length === 0)) {
            return null;
        }
        return {host: peer.addresses[0], port: peer.port, peer: {token: peer.token, service: name}};
    }
    if (where.kind === 'external') {
        return address_of(where.upstream);
    }
    if (where.kind === 'program') {
        return await program_target(where);
    }
    if (where.kind === 'docker') {
        return await docker_target(where, options);
    }
    if (where.kind === 'compose') {
        return await compose_target(where, options);
    }
    return null;
}

// A container's address stops being trusted the moment a connection to it fails, and while serviceman starts
// or stops it here (agent_serve): one made again has another port, and none listens the moment it starts.
// `words` name what is forgotten: a service, its container or its folder
agent_service_target.forget = function (words) {
    for (const key of Object.keys(known).concat(Array.from(listening))) {
        if (key.split('|').some(v => words.includes(v))) {
            delete known[key];
            listening.delete(key);
        }
    }
};

// A container answers at the port docker gave it; asleep, it is started. Requests that come together
// wake it once.
async function docker_target(where, options)
{
    const key = `${where.service}|${where.container}|${where.port}`;
    const kept = known[key];
    if ((kept !== undefined) && (Date.now() - kept.at < KNOWN_MS)) {
        return kept.target;
    }
    let target = (waking[where.service] === undefined) ? await docker_port(where, options) : null;
    if (target === null) {
        if (waking[where.service] === undefined) {
            waking[where.service] = docker_wake(where, options).finally(function () {
                delete waking[where.service];
            });
        }
        target = await waking[where.service];
        if (target === null) {
            return null;
        }
    }
    else if (await is_listening(key, target) === false) {
        return null;
    }
    known[key] = {target, at: Date.now()};
    return target;
}

async function docker_wake(where, options)
{
    const answer = await agent_shell([options.docker, 'inspect', '--format', container_from_inspect.FORMAT, where.container]);
    if (answer.ok === false) {
        return null;
    }
    const found = container_from_inspect(answer.stdout);
    if (found.running || (is_as_now(where, found) === false)) {
        return null;
    }
    const engine = await agent_engine_read(options);
    const started = await agent_shell([engine.command, 'start', where.container], {env: env_from_engine(engine, process.env)});
    if (started.ok === false) {
        return null;
    }
    const target = await docker_port(where, options);
    if ((target === null) || (await answers(target, WAKE_MS) === false)) {
        return null;
    }

    // serviceman is told at once, so its page does not go on saying the service sleeps
    told_started(where.service);
    return target;
}

// Whether a container asleep is what its service is now, by what the table says of it (doors_table). One
// changed meanwhile, its image, a variable, a secret, is not: woken here, it would answer as it was
// before. A serviceman from before says nothing of it, and it is woken as it is.
function is_as_now(where, found)
{
    if (where.wanted === undefined) {
        return true;
    }
    return (where.wanted !== null) && container_fits(where.wanted, found) && agent_program_ready(where);
}

// A docker service kept as a folder answers from the container that publishes its port, as
// `docker compose ps` there lists it; asleep, it is woken as serviceman starts it, by
// `docker compose up -d` in the folder. Requests that come together wake it once.
async function compose_target(where, options)
{
    const key = `${where.service}|${where.cwd}|${where.port}`;
    const kept = known[key];
    if ((kept !== undefined) && (Date.now() - kept.at < KNOWN_MS)) {
        return kept.target;
    }
    let target = (waking[where.service] === undefined) ? await compose_port(where, options) : null;
    if (target === null) {
        if (waking[where.service] === undefined) {
            waking[where.service] = compose_wake(where, options).finally(function () {
                delete waking[where.service];
            });
        }
        target = await waking[where.service];
        if (target === null) {
            return null;
        }
    }
    else if (await is_listening(key, target) === false) {
        return null;
    }
    known[key] = {target, at: Date.now()};
    return target;
}

async function compose_wake(where, options)
{
    const engine = await agent_engine_read(options);
    const up = await agent_shell([engine.command, 'compose', '--project-directory', where.cwd, 'up', '-d'], {env: env_from_engine(engine, process.env)});
    if (up.ok === false) {
        return null;
    }
    const target = await compose_port(where, options);
    if ((target === null) || (await answers(target, WAKE_MS) === false)) {
        return null;
    }
    told_started(where.service);
    return target;
}

async function compose_port(where, options)
{
    const said = await agent_shell([options.docker, 'compose', '--project-directory', where.cwd, 'ps', '--format', 'json']);
    if (said.ok === false) {
        return null;
    }
    try {
        return compose_port_container(said.stdout, where.port).upstream;
    }
    catch {
        return null;
    }
}

// `127.0.0.1:32771`, or `0.0.0.0:32771` and `[::]:32771` for a port on every address — any of
// which is reached here on the loopback
async function docker_port(where, options)
{
    const said = await agent_shell([options.docker, 'port', where.container, `${where.port}/tcp`]);
    if ((said.ok === false) || (said.stdout === '')) {
        return null;
    }
    const line = said.stdout.split('\n')[0].trim();
    const at = line.lastIndexOf(':');
    const host = line.slice(0, at).replace(/^\[|\]$/g, '');
    const port = parseInt(line.slice(at + 1), 10);
    if (Number.isNaN(port)) {
        return null;
    }
    return {host: ((host === '0.0.0.0') || (host === '::') || (host === '')) ? '127.0.0.1' : host, port};
}

// Whether the program in there answers http before the time is up. A connection taken is not
// enough: docker's port is open the moment the container starts, long before the program behind
// it listens, and a request carried in then is dropped. Any answer at all will do — a 404 is a
// program that is up.
async function answers(target, within_ms)
{
    const until = Date.now() + within_ms;
    while (Date.now() < until) {
        if (await answers_http(target, false)) {
            return true;
        }
        await timers.setTimeout(WAKE_STEP_MS);
    }
    return false;
}

// Whether a service that was found running listens yet, asked until it did once. One that does not is
// on its way up: serviceman, which waits for it, gets the request, and with serviceman away the request
// waits here. One that takes a request and is slow with it listens.
async function is_listening(key, target)
{
    const until = (agent_doors_state.link === null) ? Date.now() + WAKE_MS : 0;
    while (listening.has(key) === false) {
        if (await answers_http(target, true)) {
            listening.add(key);
        }
        else if (Date.now() >= until) {
            return false;
        }
        else {
            await timers.setTimeout(WAKE_STEP_MS);
        }
    }
    return true;
}

// One ask, `slow` being what no answer within its time says
function answers_http(target, slow)
{
    return new Promise(function (resolve) {
        const asking = http.request({host: target.host, port: target.port, method: 'GET', path: '/', agent: false, headers: {connection: 'close'}}, function (answer) {
            answer.resume();
            resolve(true);
        });
        asking.setTimeout(ASK_MS, function () {
            resolve(slow);
            asking.destroy(new Error('no answer in time'));
        });
        asking.on('error', function () {
            resolve(false);
        });
        asking.end();
    });
}

// A program of this machine that sleeps is started again here, from the start this agent kept of
// it, while that start is of the definition serviceman wrote in the table and its secrets and folder are
// as they are now (agent_program_ready) — which is what wakes it with serviceman away. One kept of
// another definition, or none, is serviceman's to start: the request goes to it. Requests that come
// together start it once.
async function program_target(where)
{
    const out = {host: '127.0.0.1', port: where.port};
    if (Object.keys(agent_doors_state.programs).some(v => v.startsWith(`${where.service}#`)) && (waking[where.service] === undefined)) {
        if (await is_listening(`${where.service}|program|${where.port}`, out) === false) {
            return null;
        }
        return out;
    }
    if (waking[where.service] === undefined) {
        waking[where.service] = program_wake(where, out).finally(function () {
            delete waking[where.service];
        });
    }
    return await waking[where.service];
}

async function program_wake(where, target)
{
    const kept = agent_program_kept(where.service, 1);
    if ((kept === null) || (kept.spec !== where.spec) || (agent_program_ready(where) === false)) {
        return null;
    }
    try {
        agent_program_start({programs: agent_doors_state.programs}, kept);
    }
    catch {
        return null;
    }
    if (await answers(target, WAKE_MS) === false) {
        return null;
    }
    told_started(where.service);
    return target;
}

// A service this agent started is one serviceman should know is up; with no link, it hears of
// it from the numbers the next time there is one
function told_started(service)
{
    const link = agent_doors_state.link;
    if (link === null) {
        return;
    }
    try {
        link_send_message(link.link, {type: 'door_started', service});
    }
    catch {
        // The link went as it was told; the numbers carry it when it is back
    }
}

// `127.0.0.1:8080`, `host:8080` or `http://host:8080` as an upstream is written
function address_of(upstream)
{
    const text = String(upstream).replace(/^https?:\/\//, '').replace(/\/.*$/, '');
    const at = text.lastIndexOf(':');
    if (at === -1) {
        return {host: text, port: 80};
    }
    return {host: text.slice(0, at).replace(/^\[|\]$/g, ''), port: parseInt(text.slice(at + 1), 10)};
}

module.exports = agent_service_target;
