const app_from_config = require('../src/main/src/helpers/app_from_config');
const assert = require('assert');
const child_process = require('child_process');
const containers_kill = require('./containers_kill');
const fetch_host = require('./fetch_host');
const fs = require('fs');
const os = require('os');
const path = require('path');
const profile_from_db = require('../src/main/src/helpers/profile_from_db');
const programs_kill = require('./programs_kill');
const server_start = require('../src/main/src/helpers/server_start');
const timers = require('timers/promises');
const zip_bytes = require('./fixtures/zip_bytes');

const AGENT = path.join(__dirname, '..', 'src', 'agent', 'index.js');
const DOCKER_BIN = path.join(__dirname, 'bin', 'docker');
const REMOTES = [{name: 'vps1', token: '0123456789abcdef0123456789abcdef'}, {name: 'vps2', token: 'fedcba9876543210fedcba9876543210'}];
// Any image of node: the stand-in docker runs its program as it is (tests/bin/docker)
const IMAGE = 'node:26-alpine';
const UNTIL_MS = 15000;

// serviceman on a config file of its own, in this process, and two machines it may be sent apps
// for, vps1 and vps2: each an agent of this repository, a process with a folder of its own, docker
// on it the tests' stand-in. `json` goes over the config's own keys, `machines` are those dialled
// in from the start.
//
//     {app, dir, port, control, call, put, path_of, page_of, machine_start, serviceman_stop, folder_of,
//      config_kept, containers, docker_commands, tokens_kept, token_make, nothing_left, until}
async function app_folder_rig(t, json = {}, machines = ['vps1'])
{
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'serviceman-app-folder-'));
    const config_path = path.join(dir, 'serviceman.json');
    process.env.SERVICEMAN_TEST_STATE = path.join(dir, 'docker.json');
    fs.writeFileSync(config_path, JSON.stringify(Object.assign({
        listen: {host: '127.0.0.1', port: 0},
        control: {host: 'serviceman.localhost', port: 0},
        remotes: REMOTES,
        services: [],
    }, json), null, 4));
    const app = app_from_config(await profile_from_db(config_path));
    app.state_dir = path.join(dir, 'data');
    const servers = await server_start(app);
    const agents = [];
    t.after(async function () {
        for (const agent of agents) {
            agent.kill('SIGKILL');
        }
        for (const door of [servers.server, servers.control]) {
            door.close();
            door.closeAllConnections();
        }
        await until(() => app.remotes.every(v => (v.state.phase !== 'online')), 'the machines are gone');
        containers_kill();
        for (const remote of REMOTES) {
            programs_kill(path.join(dir, remote.name));
        }
        await until(() => folder_removed(dir), 'the folder of the test is removed');
    });
    const port = servers.server.address().port;
    const control = servers.control.address().port;
    for (const name of machines) {
        await machine_start(name);
    }
    return {app, dir, port, control, call, put, path_of, page_of, machine_start, serviceman_stop, folder_of, config_kept, containers, docker_commands, tokens_kept, token_make, nothing_left, until};

    // A call of the control API, its answer's body read back
    //
    //     await rig.call('DELETE', '/api/v1/apps/notes', undefined, token)
    //     {status: 200, body: {ok: true, …}}
    async function call(method, asked, body, token, headers) {
        const answer = await fetch_host({port: control, method, path: asked, token, headers, body: ((body === undefined) || Buffer.isBuffer(body)) ? body : JSON.stringify(body)});
        return {status: answer.status, body: JSON.parse(answer.body)};
    }

    // An app put on a machine: `given` over vps1 and the image, `files` as zip_bytes takes them,
    // `env` its variables, for the header X-App-Env
    function put(name, files, given, token, env) {
        const headers = (env === undefined) ? undefined : {'x-app-env': Buffer.from(JSON.stringify(env)).toString('base64')};
        return call('PUT', path_of(name, given), zip_bytes(files), token, headers);
    }

    function path_of(name, given) {
        return `/api/v1/apps/${name}/folder?${new URLSearchParams(Object.assign({remote: 'vps1', image: IMAGE}, given))}`;
    }

    // What a visitor of the app gets: [200, 'Notes 1']
    async function page_of(name) {
        const answer = await fetch_host({port, host: `${name}.localhost`, path: '/', token: null});
        return [answer.status, answer.body];
    }

    // A machine dialled in, its agent given more of an environment, a door say; its agent's process
    async function machine_start(name, env) {
        const machine_dir = path.join(dir, name);
        fs.mkdirSync(machine_dir, {recursive: true});
        const agent = child_process.spawn(process.execPath, [AGENT, '--url', `http://127.0.0.1:${control}`, '--token', REMOTES.find(v => (v.name === name)).token, '--docker', DOCKER_BIN], {
            cwd: machine_dir,
            stdio: 'ignore',
            env: Object.assign({}, process.env, {SERVICEMAN_AGENT_DIR: machine_dir, SERVICEMAN_TAILSCALE: path.join(machine_dir, 'no-tailscale'), SERVICEMAN_LOG_DIR: 'none'}, env),
        });
        agents.push(agent);
        await until(() => app.remote_by_name[name].state.phase === 'online', `${name} dials in`);
        return agent;
    }

    // serviceman away, as on a laptop that is closed: its links are cut, and the machines go on
    async function serviceman_stop() {
        for (const door of [servers.server, servers.control]) {
            door.close();
            door.closeAllConnections();
        }
        for (const remote of app.remotes.filter(v => (v.state.socket !== null))) {
            remote.state.socket.destroy();
        }
        await until(() => app.remotes.every(v => (v.state.phase !== 'online')), 'the links are cut');
    }

    // Where an app's folder is on vps1
    function folder_of(name) {
        return path.join(dir, 'vps1', 'services', name);
    }

    function config_kept() {
        return JSON.parse(fs.readFileSync(config_path, 'utf8'));
    }

    // The stand-in docker's containers by name
    function containers() {
        const file = process.env.SERVICEMAN_TEST_STATE;
        return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')).containers : {};
    }

    // Every command line it was given, the run of a program or of a step among them
    function docker_commands() {
        return JSON.parse(fs.readFileSync(process.env.SERVICEMAN_TEST_STATE, 'utf8')).commands;
    }

    // The tokens as their file keeps them
    function tokens_kept() {
        const file = path.join(dir, 'data', 'control_tokens.json');
        return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : [];
    }

    // A token of the app_folders right, kept to the apps it makes, on vps1, unless `more` says
    // otherwise
    async function token_make(label, more) {
        const answer = await call('POST', '/api/v1/tokens', Object.assign({label, remotes: ['vps1'], rights: ['app_folders'], apps_own: true}, more));
        assert.strictEqual(answer.status, 200, JSON.stringify(answer.body));
        return answer.body.token;
    }

    // That nothing of an app is left: not in the config, on its machine, in its docker, on a
    // token's list, nor in the way of the next one
    function nothing_left(name) {
        const left = {config: config_kept().services.map(v => v.name), running: app.services.map(v => v.name), folder: fs.existsSync(folder_of(name)), container: Object.keys(containers()), listed: tokens_kept().flatMap(v => v.apps || []), making: Object.keys(app.apps_making), sending: Array.from(app.files_sending)};
        assert.deepStrictEqual(left, {config: [], running: [], folder: false, container: [], listed: [], making: [], sending: []});
    }
}

// Waits until `ready()` is true, `what` said when it never is
async function until(ready, what)
{
    const end = Date.now() + UNTIL_MS;
    while (await ready() === false) {
        assert.ok(Date.now() < end, `${what}: not within ${UNTIL_MS}ms`);
        await timers.setTimeout(25);
    }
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

// The two machines as the config names them
app_folder_rig.REMOTES = REMOTES;

// A small web app as an agent zips it: bin/run alone, answering the text given on the port it
// is told, more files beside it
//
//     app_files('Notes 1')   [{name: 'bin/run', bytes, mode: 0o755}]
app_folder_rig.app_files = function (said, more = []) {
    const program = `require('http').createServer((req, res) => res.end(${JSON.stringify(said)})).listen(Number(process.env.PORT), '0.0.0.0');`;
    return [{name: 'bin/run', bytes: Buffer.from(`#!/usr/bin/env node\n${program}\n`), mode: 0o755}].concat(more);
};

// A file of an app, run or read
app_folder_rig.file = function (name, text, mode = 0o644) {
    return {name, bytes: Buffer.from(text), mode};
};

module.exports = app_folder_rig;
