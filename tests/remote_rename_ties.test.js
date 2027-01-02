const app_from_config = require('../src/main/src/helpers/app_from_config');
const assert = require('assert');
const config_from_json = require('../src/main/src/helpers/config_from_json');
const control_token_hash = require('../src/main/src/helpers/control_token_hash');
const fetch_host = require('./fetch_host');
const fs = require('fs');
const os = require('os');
const path = require('path');
const server_start = require('../src/main/src/helpers/server_start');
const test = require('node:test');

const TOKEN = '0123456789abcdef0123456789abcdef';
// The token of a caller that sees vps1 and no other remote
const READER = 'reader-of-vps1';
const CONFIG = {listen: {host: '127.0.0.1', port: 0}, control: {host: 'serviceman.localhost', port: 0}, remotes: [{name: 'vps1', token: TOKEN}, {name: 'vps2', token: TOKEN.replace('0', '1')}], services: []};
// What is kept of vps1 in the state folder, and of vps2 beside it
const STATE = {
    'control_tokens.json': [
        {id: 'a1', label: 'reader', sha256: control_token_hash(READER), remotes: ['vps1'], rights: ['status'], folders: [], services: []},
        {id: 'a2', label: 'both', sha256: control_token_hash('both'), remotes: ['vps2', 'vps1'], rights: ['status'], folders: [], services: [], apps: [], apps_left: [{name: 'notes', remote: 'vps2', folder: '/srv/services/notes'}]},
        {id: 'a3', label: 'every', sha256: control_token_hash('every'), remotes: ['*'], rights: ['status'], folders: [], services: [], apps: [], apps_left: [{name: 'notes', remote: 'vps1', folder: '/srv/services/notes'}, {name: 'pad', remote: 'vps2', folder: '/srv/services/pad'}]},
    ],
    'databases.json': {servers: [{name: 'shop', engine: 'mysql', version: '8.4', remote: 'vps1', root: 'secret', users: {}, phase: 'up', port: 33060}, {name: 'blog', engine: 'mysql', version: '8.4', remote: 'vps2', root: 'secret', users: {}, phase: 'up', port: 33061}]},
    'remote_kinds.json': {vps1: 'home', vps2: 'laptop'},
    'remotes_claimed.json': ['vps1'],
    'shared_folders.json': {
        home: {remote: 'vps1', address: '100.64.0.20', redis_port: 16379, s3_port: 13900, secrets: {}, phase: 'ready', error: null},
        folders: [{name: 'photos', created: '2026-12-01T00:00:00.000Z'}],
        mounts: [{folder: 'photos', remote: 'vps1', path: '/home/user/photos', mode: 'rw'}, {folder: 'photos', remote: 'vps2', path: '/home/user/photos', mode: 'ro'}],
        told: ['vps1', 'vps2'],
    },
    'vulnerabilities.json': {found: {vps1: {'CVE-2026-0002': {at: 1000, fix_at: null}}}, seen: {vps1: 2000, vps2: 3000}},
};

// It is the same remote: all that is kept of it goes with it, what is kept of another stays, and
// the old name is left with none of it, for a remote that takes it later
test('a remote renamed takes along all that is kept under its name', async function (t) {
    const app = app_made(t, STATE);
    const port = await control_port(t, app);
    const answer = await call(port, 'PUT', '/api/v1/remotes/vps1', {body: {remote: {name: 'desktop', token: TOKEN}}});
    assert.strictEqual(answer.status, 200, JSON.stringify(answer.body));

    const moved = JSON.parse(JSON.stringify(STATE).replaceAll('"vps1"', '"desktop"'));
    moved['remote_kinds.json'] = {vps1: 'server', vps2: 'laptop', desktop: 'home'};
    moved['remotes_claimed.json'] = ['desktop', 'vps1'];
    assert.deepStrictEqual(state_read(app, Object.keys(STATE)), moved);

    // And so it is on the pages at once, with no restart
    const owner = (await call(port, 'GET', '/api/v1/status')).body.remotes;
    assert.deepStrictEqual(owner.map(v => [v.name, v.kind]), [['desktop', 'home'], ['vps2', 'laptop']]);
    const reader = (await call(port, 'GET', '/api/v1/status', {token: READER})).body.remotes;
    assert.deepStrictEqual(reader.map(v => v.name), ['desktop']);
    const {servers} = (await call(port, 'GET', '/api/v1/databases')).body;
    assert.deepStrictEqual(servers.map(v => [v.name, v.remote]), [['shop', 'desktop'], ['blog', 'vps2']]);
    const {folders} = (await call(port, 'GET', '/api/v1/shared-folders?live=0')).body;
    assert.deepStrictEqual(folders[0].mounts.map(v => [v.remote, v.state]), [['desktop', 'waiting'], ['vps2', 'waiting']]);
});

// The new name was put on the token by hand before: it stands there once
test('a token that has the new name already has it once', async function (t) {
    const app = app_made(t, {'control_tokens.json': [Object.assign({}, STATE['control_tokens.json'][0], {remotes: ['desktop', 'vps2', 'vps1']})]});
    const port = await control_port(t, app);
    assert.strictEqual((await call(port, 'PUT', '/api/v1/remotes/vps1', {body: {remote: {name: 'desktop', token: TOKEN}}})).status, 200);
    assert.deepStrictEqual(state_read(app, ['control_tokens.json'])['control_tokens.json'][0].remotes, ['desktop', 'vps2']);
});

// The remotes of a token are those the owner ticked: a removed one is none of them any more, and
// another remote that takes its name was never ticked
test('a remote removed leaves every token, and a remote that takes its name is on none of them', async function (t) {
    const app = app_made(t, STATE);
    const port = await control_port(t, app);
    assert.strictEqual((await call(port, 'DELETE', '/api/v1/remotes/vps1')).status, 200);
    const [reader, both, every] = (await call(port, 'GET', '/api/v1/tokens')).body.tokens;
    assert.deepStrictEqual([reader, both, every].map(v => [v.label, v.remotes]), [['reader', []], ['both', ['vps2']], ['every', ['*']]]);

    // Nor has any the folder that an app of its own left on it
    assert.deepStrictEqual(state_read(app, ['control_tokens.json'])['control_tokens.json'].map(v => (v.apps_left || []).map(vv => vv.name)), [[], ['notes'], ['pad']]);

    // What the page has read of a token goes back whole with one field changed, and is taken
    const saved = await call(port, 'PUT', '/api/v1/tokens/a2', {body: {label: 'vps2 alone', remotes: both.remotes, rights: both.rights}});
    assert.deepStrictEqual([saved.status, saved.body.error], [200, undefined]);

    assert.strictEqual((await call(port, 'POST', '/api/v1/remotes', {body: {remote: {name: 'vps1', token: TOKEN.replace('0', '2')}}})).status, 200);
    assert.deepStrictEqual((await call(port, 'GET', '/api/v1/status', {token: READER})).body.remotes, []);
    assert.deepStrictEqual((await call(port, 'GET', '/api/v1/status', {token: 'every'})).body.remotes.map(v => v.name), ['vps2', 'vps1']);
});

// Its remote was taken out of the config with serviceman stopped, so nothing took it off the token
test('a new remote is on no token, one with its name on it already among them', async function (t) {
    const app = app_made(t, {'control_tokens.json': [Object.assign({}, STATE['control_tokens.json'][0], {remotes: ['desktop', 'vps1']})]});
    const port = await control_port(t, app);
    assert.strictEqual((await call(port, 'POST', '/api/v1/remotes', {body: {remote: {name: 'desktop', token: TOKEN.replace('0', '2')}}})).status, 200);
    assert.deepStrictEqual(state_read(app, ['control_tokens.json'])['control_tokens.json'][0].remotes, ['vps1']);
});

// The last folder went from it while it was away: it is told so once it is back, by its new name
test('a remote renamed before it was told that its last shared folder went is still told', async function (t) {
    const app = app_made(t, {'shared_folders.json': {home: null, folders: [], mounts: [], told: ['vps1']}});
    const port = await control_port(t, app);
    assert.strictEqual((await call(port, 'PUT', '/api/v1/remotes/vps1', {body: {remote: {name: 'desktop', token: TOKEN}}})).status, 200);
    assert.deepStrictEqual(state_read(app, ['shared_folders.json'])['shared_folders.json'].told, ['desktop']);
});

test('a new name that is refused, and a save that keeps the name, move nothing', async function (t) {
    const app = app_made(t, STATE);
    const port = await control_port(t, app);
    const taken = await call(port, 'PUT', '/api/v1/remotes/vps1', {body: {remote: {name: 'vps2', token: TOKEN}}});
    assert.deepStrictEqual([taken.status, /"vps2" is used twice/.test(taken.body.error)], [400, true], JSON.stringify(taken.body));
    assert.strictEqual((await call(port, 'PUT', '/api/v1/remotes/vps1', {body: {remote: {name: 'vps1', title: 'Under the desk', token: TOKEN}}})).status, 200);
    assert.deepStrictEqual(state_read(app, Object.keys(STATE)), STATE);
});

// Nothing has moved when one of the files does not read: the answer says so, the name stays
test('a state file that does not read refuses the new name, and nothing has moved', async function (t) {
    const app = app_made(t, STATE);
    fs.writeFileSync(path.join(app.state_dir, 'shared_folders.json'), '{"home": nu');
    const port = await control_port(t, app);
    assert.strictEqual((await call(port, 'PUT', '/api/v1/remotes/vps1', {body: {remote: {name: 'desktop', token: TOKEN}}})).status, 500);
    const others = Object.keys(STATE).filter(v => v !== 'shared_folders.json');
    assert.deepStrictEqual(state_read(app, others), Object.fromEntries(others.map(v => [v, STATE[v]])));
    assert.deepStrictEqual(app.remotes.map(v => v.name), ['vps1', 'vps2']);
});

function app_made(t, state)
{
    const app = app_from_config(config_from_json(CONFIG, __dirname));
    app.state_dir = fs.mkdtempSync(path.join(os.tmpdir(), 'serviceman-rename-'));
    t.after(() => fs.rmSync(app.state_dir, {recursive: true, force: true}));
    app.config.path = path.join(app.state_dir, 'serviceman.json');
    fs.writeFileSync(app.config.path, JSON.stringify(CONFIG));
    for (const [name, value] of Object.entries(state)) {
        fs.writeFileSync(path.join(app.state_dir, name), JSON.stringify(value));
    }
    return app;
}

async function control_port(t, app)
{
    const servers = await server_start(app);
    t.after(function () {
        for (const door of [servers.server, servers.control, servers.socket]) {
            if ((door !== undefined) && (door !== null)) {
                door.close();
            }
        }
    });
    return servers.control.address().port;
}

// The files of the state folder, by name, as they are on the disk
function state_read(app, names)
{
    return Object.fromEntries(names.map(v => [v, JSON.parse(fs.readFileSync(path.join(app.state_dir, v), 'utf8'))]));
}

async function call(port, method, pathname, {body, token} = {})
{
    const headers = Object.assign({}, (body === undefined) ? {} : {'content-type': 'application/json'}, (token === undefined) ? {} : {authorization: `Bearer ${token}`});
    const answer = await fetch_host({port, host: '127.0.0.1', path: pathname, method, headers, body: (body === undefined) ? undefined : JSON.stringify(body)});
    return {status: answer.status, body: JSON.parse(answer.body)};
}
