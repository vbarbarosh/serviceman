const app_from_config = require('../src/main/src/helpers/app_from_config');
const assert = require('assert');
const component_drive = require('./component_drive');
const config_from_json = require('../src/main/src/helpers/config_from_json');
const path = require('path');
const problems_check = require('../src/main/src/helpers/problems_check');
const test = require('node:test');
const view_from_remote = require('../src/main/src/helpers/view_from_remote');
const {createSSRApp} = require('vue');
const {renderToString} = require('vue/server-renderer');

const PUBLIC = path.join(__dirname, '..', 'src', 'main', 'public');
const OWN = 'systemctl --user status serviceman-agent';
const SYSTEM = 'systemctl status serviceman-agent';

// The address the page was opened at, which its lines to run name
globalThis.location = {protocol: 'http:', hostname: 'serviceman.localhost', host: 'serviceman.localhost:3001'};

// Each remote was given root's line, and where the agent is its own user's the system's systemd
// says there is no such unit
test('a remote that is away gives the line of whoever runs its agent, to its page and to Health', async function () {
    const app = app_from_config(config_from_json({remotes: [{name: 'laptop', token: 'a'.repeat(32)}], services: []}, '/tmp'));
    const [remote] = app.remotes;
    remote.state.left_at = Date.now();

    // The last two: an agent too old to say, and a remote not heard from since serviceman started
    for (const [said, command] of [[{user: 'user'}, OWN], [{user: 'root'}, SYSTEM], [{}, `${SYSTEM}; ${OWN}`], [null, `${SYSTEM}; ${OWN}`]]) {
        remote.state.resources = (said === null) ? null : Object.assign({cpu: {count: 1, model: 'cpu'}, mem: {total: 1}, disk: {path: '/', total: 1, free: 1}}, said);
        assert.strictEqual(view_from_remote(remote).agent_status_command, command);
        await problems_check(app);
        assert.strictEqual(app.problems.get('remote_offline:laptop').fix, `Check there: ${command}`);
    }
});

// Before another agent is put in its place. One only named so far has none to ask
test('Install of a remote that is away begins with that line', async function () {
    const {default: remote_install} = await import(path.join(PUBLIC, 'remote_install.js'));
    async function drawn(linked_once) {
        const view = {name: 'laptop', phase: 'offline', left_at: null, linked_once, agent_status_command: OWN};
        const html = await renderToString(createSSRApp(remote_install, {view, control: {host: 'serviceman.localhost'}, tailnet: null}));
        return html.replace(/<!--.*?-->/g, '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
    }
    assert.match(await drawn(true), new RegExp(`^Agent status \\$ ${OWN} `));
    assert.doesNotMatch(await drawn(false), /Agent status/);
});
