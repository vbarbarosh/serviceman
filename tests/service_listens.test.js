const app_from_config = require('../src/main/src/helpers/app_from_config');
const assert = require('assert');
const config_from_json = require('../src/main/src/helpers/config_from_json');
const free_port = require('./free_port');
const http = require('http');
const instance_start = require('../src/main/src/helpers/instance_start');
const link_read = require('../src/helpers/link_read');
const listens_said = require('../src/main/src/helpers/listens_said');
const net = require('net');
const service_listens = require('../src/main/src/helpers/service_listens');
const stream = require('stream');
const test = require('node:test');
const tunnel_read = require('../src/main/src/helpers/tunnel_read');
const wait_http_answer = require('../src/main/src/helpers/wait_http_answer');

// An app that took 8099, on a service told 8082: the page waited a minute, twice, and asked
// whether 8082 was the port, with the answer in the machine's own list of sockets
test('a program that listens on another port than it was told: the page says which', async function () {
    const service = program({port: 8082});
    const listens = await service_listens(app_with({
        port_list: {items: [
            socket('0.0.0.0', 22, 7),
            socket('127.0.0.1', 8099, 80),
            socket('*', 9229, 81),
            Object.assign(socket('0.0.0.0', 5353, 80), {proto: 'udp'}),
        ]},
        proc_list: {items: [{pid: 7, ppid: 1}, {pid: 78, ppid: 1}, {pid: 81, ppid: 80}, {pid: 80, ppid: 78}]},
    }), service, instance({pid: 78}));
    assert.deepStrictEqual(listens, {ports: [8099, 9229], apart: [], from: 'sockets'}, 'those of its process and of the ones under it');
    assert.deepStrictEqual(listens_said(service, listens), {text: 'it listens on 8099 and 9229, not on 8082', ports: [8099, 9229]});
    assert.strictEqual(listens_said(program({port: 8099}), listens), null, 'it listens where it was told: it has only not answered yet');
    assert.strictEqual(listens_said(service, {ports: [3000, 3001, 5173], apart: [], from: 'sockets'}).text, 'it listens on 3000, 3001 and 5173, not on 8082');
    assert.strictEqual(listens_said(service, null), null);
    assert.strictEqual(listens_said(service, {ports: [], apart: [], from: 'sockets'}), null, 'nothing of it listens yet');
});

test('a program that listens where serviceman does not ask: at which address, and what to change', async function () {
    const service = program({port: 5173});
    async function said(address) {
        const listens = await service_listens(app_with({port_list: {items: [socket(address, 5173, 78)]}, proc_list: {items: []}}), service, instance({pid: 78}));
        return listens_said(service, listens);
    }
    assert.deepStrictEqual(await said('::1'), {text: 'it listens on [::1]:5173, and is asked on 127.0.0.1: have it listen there', ports: []});
    assert.deepStrictEqual(await said('100.64.0.20'), {text: 'it listens on 100.64.0.20:5173, and is asked on 127.0.0.1: have it listen there', ports: []});
    for (const address of ['*', '0.0.0.0', '::', '127.0.0.1', '::ffff:127.0.0.1']) {
        assert.strictEqual(await said(address), null, `${address} answers`);
    }
});

test('a container: its own sockets, read in it, docker\'s name server left out', async function () {
    const service = container({port: 8082});
    const asked = [];
    const listens = await service_listens(app_with({docker: function ({argv}) {
        asked.push(argv.join(' '));

        // cat says no to the second file and still gives the first
        return {ok: false, stdout: proc_net('0B00007F:B0A5', '00000000:1FA3', '00000000000000000000000000000000:1FA3'), stderr: "cat: can't open '/proc/net/tcp6'"};
    }}), service, instance({}));
    assert.deepStrictEqual(asked, ['exec serviceman-whoami cat /proc/net/tcp /proc/net/tcp6']);
    assert.deepStrictEqual(listens, {ports: [8099], apart: [], from: 'sockets'});
    assert.deepStrictEqual(listens_said(service, listens), {text: 'it listens on 8099 inside, not on 8082', ports: [8099]});
});

test('a container that listens for itself alone: the right port, and nothing reaches it', async function () {
    const service = container({port: 8082});
    async function said(...addresses) {
        return listens_said(service, await service_listens(app_with({docker: () => ({ok: true, stdout: proc_net(...addresses), stderr: ''})}), service, instance({})));
    }
    const text = 'it listens on 127.0.0.1:8082 inside, which nothing outside its container reaches: have it listen on 0.0.0.0';
    assert.deepStrictEqual(await said('0100007F:1F92'), {text, ports: []});
    assert.deepStrictEqual(await said('0000000000000000FFFF00000100007F:1F92'), {text, ports: []});
    assert.deepStrictEqual(await said('0100007F:0050', '0100007F:1F92'), {text, ports: []}, 'the port it was told is the one spoken of');
    assert.deepStrictEqual(await said('00000000000000000000000001000000:1F92'), {text: text.replace('127.0.0.1', '[::1]'), ports: []});
});

test('a container with no cat in it: the ports its image opens', async function () {
    const service = container({port: 8082});
    async function heard(exposed) {
        return await service_listens(app_with({docker: v => ((v.argv[0] === 'exec') ? {ok: false, stdout: '', stderr: 'exec: "cat": executable file not found in $PATH'} : {ok: true, stdout: `${exposed}\n`, stderr: ''})}), service, instance({}));
    }
    const listens = await heard('{"80/tcp":{},"53/udp":{},"8082/tcp":{}}');
    assert.deepStrictEqual(listens, {ports: [80], apart: [], from: 'image'}, 'docker adds the port it publishes to the image\'s own');
    assert.deepStrictEqual(listens_said(service, listens), {text: 'its image opens 80, not 8082', ports: [80]});
    assert.strictEqual(listens_said(service, await heard('null')), null);
});

test('a docker service kept as a folder is asked by the name compose gave its container', async function () {
    const asked = [];
    const service = container({port: 8082, image: null, cwd: '/srv/shop', state: {instances: [{slot: 1, container: 'shop-web-1'}]}});
    const app = app_with({docker: function ({argv}) {
        asked.push(argv[1]);
        return {ok: true, stdout: proc_net('00000000:1FA3'), stderr: ''};
    }});
    assert.deepStrictEqual(await service_listens(app, service, instance({})), {ports: [8099], apart: [], from: 'sockets'});
    assert.deepStrictEqual(asked, ['shop-web-1']);
});

test('a start that nothing answers ends with where the program does listen, and keeps it for the page', async function (t) {
    const closed = net.createServer();
    await new Promise(function (resolve) {
        closed.listen(0, '127.0.0.1', resolve);
    });
    const port = closed.address().port;
    await new Promise(function (resolve) {
        closed.close(resolve);
    });
    const service = program({port, state: {doing: null, said: []}});
    const copy = instance({pid: 78, phase: 'starting', began_at: 1, asked_to_stop: false, ended_starting: null, listens: null, agent: new http.Agent()});
    t.after(() => copy.agent.destroy());
    const upstream = {host: '127.0.0.1', port};
    const app = app_with({port_list: {items: [socket('127.0.0.1', 8099, 78)]}, proc_list: {items: []}});
    await assert.rejects(wait_http_answer(app, service, copy, upstream, 300), {message: `nothing answered on 127.0.0.1:${port} — it listens on 8099, not on ${port}`});
    assert.deepStrictEqual(copy.listens, {ports: [8099], apart: [], from: 'sockets'});

    const deaf = app_with({port_list: {items: []}, proc_list: {items: []}});
    copy.listens = null;
    await assert.rejects(wait_http_answer(deaf, service, copy, upstream, 300), {message: `nothing answered on 127.0.0.1:${port} — connect ECONNREFUSED 127.0.0.1:${port} — is publish.port (${port}) the port it listens on inside?`}, 'nothing is known: the question stays');
});

test('a start that nothing answers did not end: how the run before it ended is not said of it', async function () {
    const app = app_from_config(config_from_json({
        listen: {},
        control: {host: 'serviceman.localhost'},
        remotes: [{name: 'vps1', token: 'x'.repeat(32)}],
        services: [{name: 'tasks', type: 'shell', remote: 'vps1', publish: {host: 'tasks.example.com', port: await free_port()}, command: 'node tasks.js', policy: {start_timeout: '200ms'}}],
    }, '/tmp'));
    machine_dials_in(app.remote_by_name.vps1, {program_start: {pid: 78}, port_list: {items: []}, proc_list: {items: []}});
    const service = app.service_by_name.tasks;
    const [copy] = service.state.instances;

    // Restart stopped the run before it
    copy.exit = 'SIGTERM';
    await assert.rejects(instance_start(app, service, copy), /nothing answered on /);
    assert.deepStrictEqual([copy.phase, copy.exit], ['failed', null]);
    copy.agent.destroy();
});

// serviceman with one machine, which answers each call with what is given for it
function app_with(answers)
{
    const remote = {name: 'vps1', state: {next_call_id: 0, calls: {}}};
    machine_dials_in(remote, answers);
    return {remote_by_name: {vps1: remote}, log_lines: []};
}

// Its calls answered; a stream into it finds nothing listening
function machine_dials_in(remote, answers)
{
    const socket = new stream.PassThrough();
    link_read(socket, function (kind, body) {
        if (kind === 'o') {
            tunnel_read(remote, 'x', Buffer.concat([body.subarray(0, 4), Buffer.from(JSON.stringify({code: 'ECONNREFUSED', message: 'connect ECONNREFUSED'}))]));
            return;
        }
        const {id, method, params} = JSON.parse(body.toString('utf8'));
        const call = remote.state.calls[id];
        clearTimeout(call.timer);
        call.resolve((typeof answers[method] === 'function') ? answers[method](params) : answers[method]);
    });
    Object.assign(remote.state, {phase: 'online', socket, resources: {can: ['port_list', 'proc_list']}});
}

function instance(more)
{
    return Object.assign({slot: 1, remote: 'vps1', pid: null}, more);
}

function program(more)
{
    return Object.assign({name: 'tasks', type: 'shell', image: null, cwd: null, remotes: ['vps1']}, more);
}

function container(more)
{
    return Object.assign({name: 'whoami', type: 'docker', image: 'demo/whoami', cwd: null, remotes: ['vps1']}, more);
}

function socket(address, port, pid)
{
    return {proto: 'tcp', address, port, state: 'LISTEN', users: [{pid, name: 'node'}]};
}

// /proc/net/tcp as a container has it: these listen, and one connection is open
function proc_net(...bound)
{
    const rows = bound.map((v, i) => `   ${i}: ${v} 00000000:0000 0A 00000000:00000000 00:00000000 00000000     0        0 ${i} 1 0000000000000000 100 0 0 10 0`);
    return ['  sl  local_address rem_address   st tx_queue rx_queue tr tm->when retrnsmt   uid  timeout inode', ...rows, '   9: 0200110A:1F92 0100110A:D2F0 01 00000000:00000000 00:00000000 00000000     0        0 9 1 0000000000000000 20 4 30 10 -1', ''].join('\n');
}
