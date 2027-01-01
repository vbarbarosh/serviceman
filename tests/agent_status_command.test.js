const app_from_config = require('../src/main/src/helpers/app_from_config');
const assert = require('assert');
const component_drive = require('./component_drive');
const component_from_file = require('./component_from_file');
const config_from_json = require('../src/main/src/helpers/config_from_json');
const problems_check = require('../src/main/src/helpers/problems_check');
const test = require('node:test');
const view_from_remote = require('../src/main/src/helpers/view_from_remote');
const {createSSRApp} = require('vue');
const {renderToString} = require('vue/server-renderer');

const OWN = 'systemctl --user status serviceman-agent';
const SYSTEM = 'systemctl status serviceman-agent';

// Each machine was given root's line, and where the agent is its own user's the system's systemd
// says there is no such unit
test('a machine that is away gives the line of whoever runs its agent, to its page and to Health', async function () {
    const app = app_from_config(config_from_json({remotes: [{name: 'laptop', token: 'a'.repeat(32)}], services: []}, '/tmp'));
    const [remote] = app.remotes;
    remote.state.left_at = Date.now();

    // The last two: an agent too old to say, and a machine not heard from since serviceman started
    for (const [said, command] of [[{user: 'user'}, OWN], [{user: 'root'}, SYSTEM], [{}, `${SYSTEM}; ${OWN}`], [null, `${SYSTEM}; ${OWN}`]]) {
        remote.state.resources = (said === null) ? null : Object.assign({cpu: {count: 1, model: 'cpu'}, mem: {total: 1}, disk: {path: '/', total: 1, free: 1}}, said);
        assert.strictEqual(view_from_remote(remote).agent_status_command, command);
        await problems_check(app);
        assert.strictEqual(app.problems.get('remote_offline:laptop').fix, `See that the machine is up and its agent runs: ${command} there.`);
    }
});

test('the red note of a machine that is away shows that line, and Copy takes the same', async function (t) {
    const remote_page = await component_from_file('serviceman.js', 'remote_page');
    const view = {name: 'laptop', agent_status_command: OWN};
    const [note] = /<span><b>\{\{ down \}\}<\/b>.*<\/span>/.exec(remote_page.template);
    const html = await renderToString(createSSRApp({template: note, props: ['view', 'down']}, {view, down: 'Not linked since 10:20'}));
    assert.ok(html.includes(`<code>${OWN}</code>`), html);

    const copied = clipboard_mocked(t);
    await component_drive(remote_page, {view, $refs: {}}).check_copy();
    assert.deepStrictEqual(copied, [OWN]);
});

// The browser's clipboard: what was written to it
function clipboard_mocked(t)
{
    const out = [];
    const before = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
    const clipboard = {
        writeText: async function (text) {
            out.push(text);
        },
    };
    globalThis.window = {isSecureContext: true};
    Object.defineProperty(globalThis, 'navigator', {configurable: true, value: {clipboard}});
    t.after(function () {
        delete globalThis.window;
        Object.defineProperty(globalThis, 'navigator', before);
    });
    return out;
}
