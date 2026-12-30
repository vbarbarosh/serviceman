const assert = require('assert');
const child_process = require('child_process');
const containers_kill = require('../containers_kill');
const fetch_host = require('../fetch_host');
const fs = require('fs');
const os = require('os');
const path = require('path');
const programs_kill = require('../programs_kill');
const timers = require('timers/promises');

const AGENT = path.join(__dirname, '..', '..', 'src', 'agent', 'index.js');
const DOCKER_BIN = path.join(__dirname, '..', 'bin', 'docker');
const PUBLIC = path.join(__dirname, '..', '..', 'src', 'main', 'public');
const SERVICEMAN = path.join(__dirname, '..', '..', 'src', 'main', 'index.js');
const UNTIL_MS = 15000;

// serviceman run as a person runs it, for one story: `node src/main/index.js serviceman.json`
// from a folder of its own, the config `json` written there, its doors on ports the system
// picks. It is asked as the page asks it, with the owner's token, and visited by hostname.
// Each machine is an agent of this repository dialled in with its token, docker on it the
// tests' stand-in (tests/bin/docker). Everything goes when the test ends: what runs is stopped
// first, as Stop on the page does, then the agents with their servermons, and serviceman.
//
//     json   the config, as serviceman.json holds it
//     out    {dir, config_path, port, control_port, lines, call, visit, page_lines,
//            machine_start, serviceman_stop, serviceman_start, until}:
//            port the door that serves the services, control_port the page's, lines
//            serviceman's log so far, one line each
async function story_rig(t, json)
{
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'serviceman-story-'));
    const config_path = path.join(dir, 'serviceman.json');
    fs.writeFileSync(config_path, JSON.stringify(json, null, 4));
    fs.mkdirSync(path.join(dir, 'state'));
    // The stand-in docker keeps its containers in this file, for every machine of the story
    process.env.SERVICEMAN_TEST_STATE = path.join(dir, 'docker.json');
    const lines = [];
    const machines = [];
    const doors = {port: null, control_port: null};
    let serviceman = serviceman_spawn(dir, config_path, lines);
    t.after(async function () {
        await services_stop(doors.control_port);
        for (const machine of machines) {
            machine.process.kill('SIGKILL');
            servermon_kill(machine.dir);
            // What a door started with serviceman away was not stopped by the page
            programs_kill(machine.dir);
        }
        serviceman.kill('SIGTERM');
        await process_ended(serviceman);
        containers_kill();
        for (const machine of machines.filter(v => v.docker_state !== undefined)) {
            containers_kill(machine.docker_state);
        }
        await until(() => folder_removed(dir), 'the story\'s folder is removed');
    });
    await until(() => lines.some(v => /\[serviceman_control\] /.test(v)) || (serviceman.exitCode !== null), 'serviceman is up');
    assert.strictEqual(serviceman.exitCode, null, lines.join('\n'));
    doors.port = port_of(lines, 'serviceman_listen');
    doors.control_port = port_of(lines, 'serviceman_control');
    return {
        dir,
        config_path,
        port: doors.port,
        control_port: doors.control_port,
        lines,
        // A call of the page: `body` sent as JSON, the answer's body read back as JSON when it
        // is JSON, as text when it is not
        //
        //     await rig.call('POST', '/api/v1/remotes', {remote: {name: 'vps1', token}})
        //     {status: 200, headers: {…}, body: {…}}
        call: function (method, url_path, body) {
            return page_call(doors.control_port, method, url_path, body);
        },
        // A visitor's request to one of the services, by the name it is served on
        //
        //     await rig.visit('whoami.localhost', '/hello')
        //     {status: 200, headers: {…}, body: 'hello from …'}
        visit: function (host, url_path) {
            return fetch_host({port: doors.port, host, path: url_path, token: null});
        },
        // The two lines Connect of New remote gives to run on a machine, written by the page's
        // own form with this serviceman's address and the remote's token
        //
        //     await rig.page_lines('0c0f…a91b')
        //     'curl -fsSL http://127.0.0.1:…/api/v1/agent.js -o serviceman-agent.js\nSERVICEMAN_LOG_DIR=…'
        page_lines: async function (token) {
            const form = (await import(path.join(PUBLIC, 'remote_form.js'))).default;
            return form.computed.lines_text.call({agent_url: `http://127.0.0.1:${doors.control_port}`, model: {token}});
        },
        // A machine's agent dialled in with its token, as the two lines the page gives run it:
        // `file` the agent fetched (this repository's own unless given), `argv` more of its
        // arguments, `env` what the line sets before it (a log folder starts servermon),
        // `docker: null` for an agent that is given no docker and finds what the machine has
        //
        //     rig.machine_start({token, file: 'serviceman-agent.js', env: {SERVICEMAN_LOG_DIR: 'logs'}})
        //     {process, dir, lines, ended}: dir the folder it runs in, lines what it said so
        //     far, ended a promise of its exit
        machine_start: function (options) {
            const machine = machine_start(dir, doors.control_port, options);
            machines.push(machine);
            return machine;
        },
        // serviceman stopped, as a person closes the laptop it runs on: the machines and what
        // runs on them go on
        //
        //     await rig.serviceman_stop()
        serviceman_stop: async function () {
            serviceman.kill('SIGTERM');
            await process_ended(serviceman);
        },
        // serviceman started again after serviceman_stop, on the same config and state, at the
        // same ports, so the machines find it where it was. A door nobody came to before the
        // stop is given its port by the story (free_port): the system may hand one it picked to
        // another program meanwhile
        //
        //     await rig.serviceman_start()
        serviceman_start: async function () {
            const before = lines.length;
            json.listen.port = doors.port;
            json.control.port = doors.control_port;
            fs.writeFileSync(config_path, JSON.stringify(json, null, 4));
            serviceman = serviceman_spawn(dir, config_path, lines);
            await until(() => lines.slice(before).some(v => /\[serviceman_control\] /.test(v)) || (serviceman.exitCode !== null), 'serviceman is up again');
            assert.strictEqual(serviceman.exitCode, null, lines.slice(before).join('\n'));
        },
        until,
    };
}

function serviceman_spawn(dir, config_path, lines)
{
    const out = child_process.spawn(process.execPath, [SERVICEMAN, config_path], {
        cwd: dir,
        stdio: ['ignore', 'pipe', 'pipe'],
        env: Object.assign({}, process.env, {SERVICEMAN_STATE_DIR: path.join(dir, 'state')}),
    });
    lines_keep(out.stdout, lines);
    lines_keep(out.stderr, lines);
    return out;
}

// Waits until `ready()` is true, `what` said when it never is
//
//     await rig.until(() => rig.lines.some(v => /remote_online/.test(v)), 'vps1 dials in')
async function until(ready, what, timeout_ms)
{
    const limit_ms = (timeout_ms === undefined) ? UNTIL_MS : timeout_ms;
    const end = Date.now() + limit_ms;
    while (await ready() === false) {
        assert.ok(Date.now() < end, `${what}: not within ${limit_ms}ms`);
        await timers.setTimeout(200);
    }
}

async function page_call(control_port, method, url_path, body)
{
    const answer = await fetch_host({port: control_port, host: 'serviceman.localhost', method, path: url_path, body: (body === undefined) ? undefined : JSON.stringify(body)});
    const json_type = /json/.test(answer.headers['content-type'] || '');
    return {status: answer.status, headers: answer.headers, body: json_type ? JSON.parse(answer.body) : answer.body};
}

// Whether the folder is gone: a docker command that a killed machine had just begun may still
// write its answer in it, and it is removed once that one has ended
function folder_removed(dir)
{
    try {
        fs.rmSync(dir, {recursive: true, force: true});
        return true;
    }
    catch (error) {
        if (error.code !== 'ENOTEMPTY') {
            throw error;
        }
        return false;
    }
}

// The agent's docker is the stand-in, unless the story has it find its own, and it asks no
// tailscale. It keeps no log folder, and so starts no servermon on the computer the tests run
// on, unless its line gives it one in `env`; a relative one is in the folder it runs in, as on
// a machine
function machine_start(dir, control_port, options)
{
    const agent_dir = fs.mkdtempSync(path.join(dir, 'machine-'));
    const file = (options.file === undefined) ? AGENT : options.file;
    const argv = [file, '--url', `http://127.0.0.1:${control_port}`, '--token', options.token].concat((options.docker === null) ? [] : ['--docker', DOCKER_BIN]).concat((options.argv === undefined) ? [] : options.argv);
    const agent = child_process.spawn(process.execPath, argv, {
        cwd: agent_dir,
        stdio: ['ignore', 'pipe', 'pipe'],
        env: Object.assign({}, process.env, {
            SERVICEMAN_AGENT_DIR: agent_dir,
            SERVICEMAN_TAILSCALE: path.join(agent_dir, 'no-tailscale'),
            SERVICEMAN_LOG_DIR: 'none',
        }, options.env),
    });
    const said = [];
    lines_keep(agent.stdout, said);
    lines_keep(agent.stderr, said);

    // The file of a stand-in of its own, which its line may name; undefined for the story's
    const docker_state = (options.env === undefined) ? undefined : options.env.SERVICEMAN_TEST_STATE;
    return {process: agent, dir: agent_dir, lines: said, docker_state, ended: process_ended(agent)};
}

// servermon outlives its agent, as it does on a machine: the one this machine's agent started,
// found as the agent finds it, by its command line `node <agent folder>/servermon.js`
function servermon_kill(agent_dir)
{
    const file = path.join(agent_dir, 'servermon.js');
    for (const name of fs.readdirSync('/proc').filter(v => /^\d+$/.test(v))) {
        let argv;
        try {
            argv = fs.readFileSync(`/proc/${name}/cmdline`, 'utf8').split('\0');
        }
        catch {
            continue;
        }
        if (argv[1] === file) {
            process.kill(Number(name), 'SIGKILL');
        }
    }
}

// What runs is stopped as the page's Stop stops it: a program is the agent's child and outlives
// the agent, so it goes before the agents do
async function services_stop(control_port)
{
    if (control_port === null) {
        return;
    }
    const status = await page_call(control_port, 'GET', '/api/v1/status').catch(() => null);
    if ((status === null) || (status.status !== 200)) {
        return;
    }
    for (const service of status.body.services) {
        if (service.phase !== 'stopped') {
            await page_call(control_port, 'POST', `/api/v1/services/${service.name}/stop`).catch(() => null);
        }
    }
}

function process_ended(child)
{
    return new Promise(function (resolve) {
        if ((child.exitCode !== null) || (child.signalCode !== null)) {
            resolve();
            return;
        }
        child.once('close', resolve);
    });
}

function lines_keep(readable, lines)
{
    let rest = '';
    readable.setEncoding('utf8');
    readable.on('data', function (chunk) {
        const parts = (rest + chunk).split('\n');
        rest = parts.pop();
        lines.push(...parts);
    });
}

// The port a start line names: `[serviceman_listen] address=127.0.0.1:42533`
function port_of(lines, event)
{
    const found = lines.map(v => v.match(new RegExp(`\\[${event}\\] .*address=127\\.0\\.0\\.1:(\\d+)`))).find(v => v !== null);
    assert.ok(found !== undefined, `serviceman says its ${event} address`);
    return Number(found[1]);
}

module.exports = story_rig;
