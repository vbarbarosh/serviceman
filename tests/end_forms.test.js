const assert = require('assert');
const component_drive = require('./component_drive');
const path = require('path');
const test = require('node:test');
const {createSSRApp} = require('vue');
const {renderToString} = require('vue/server-renderer');

const PUBLIC = path.join(__dirname, '..', 'src', 'main', 'public');
const STATE = {
    state_dir: 'data',
    remotes: [
        {name: 'laptop', title: 'Laptop', phase: 'online', tags: [], machine: {home: '/home/user'}},
        {name: 'vps1', title: '', phase: 'online', tags: [], machine: {home: '/home/user'}},
    ],
    forwards: [],
    mounts: [],
    services: [],
};

// "What it makes" said loki and home before a machine or a folder was picked: the example in the
// box, said as the name of what is made
test('a new forward and a new mount are not named before there is anything to name them by', async function () {
    const forward = await form_drive('forward_form.js', {forward: null});
    assert.strictEqual(forward.label_auto, '');
    Object.assign(forward.fresh, {from_remote: 'laptop', from: '3100'});
    assert.strictEqual(forward.label_auto, 'laptop-3100');
    forward.fresh.from = '/run/loki.sock';
    assert.strictEqual(forward.label_auto, 'loki');

    const mount = await form_drive('mount_form.js', {mount: null});
    assert.strictEqual(mount.label_auto, '');
    Object.assign(mount.fresh, {from_remote: 'laptop', from: '~/Pictures/2026/'});
    assert.strictEqual(mount.label_auto, '2026');
    mount.fresh.from = '~/';
    assert.strictEqual(mount.label_auto, 'home');
});

// A machine is one word in every form: its title, or its name where it has none
test('the forms of a forward and of a mount say a machine by its title', async function () {
    for (const [file, props] of [['forward_form.js', {forward: null}], ['mount_form.js', {mount: null}]]) {
        const form = await form_drive(file, props);
        form.fresh.from_remote = 'laptop';
        assert.strictEqual(form.from_title, 'Laptop', file);
        form.fresh.from_remote = 'vps1';
        assert.strictEqual(form.from_title, 'vps1', file);
    }
});

// A grey line at the foot of the row, of ten minutes with nothing in them, read as a stray mark
test('a forward has a line of its traffic only when something went through', async function () {
    const {moved} = (await import(path.join(PUBLIC, 'forwards_section.js'))).default.methods;
    assert.strictEqual(moved({history_sent: [0, 0], history_back: [0, 0]}), false);
    assert.strictEqual(moved({history_sent: [0, 0], history_back: [0, 12]}), true);
    assert.strictEqual(moved({history_sent: [], history_back: []}), false);
});

// On a serviceman with nothing set up each of these opened on an empty list and a Next that never
// lit, with no word of what was missing
test('a form that needs a machine or a service says what to add first, where there is none', async function () {
    const says = {
        'forward_form.js': ['No machine yet. A forward brings over what one of them has: add a remote first.'],
        'mount_form.js': ['No machine yet. A folder is mounted on one of them: add a remote first.'],
        'door_form.js': ['No machine yet. A door is on one of them: add a remote first.'],
        'load_test_form.js': ['No service yet. A test is sent at one: add a service first.', 'No machine yet. k6 runs where an agent is: add a remote first.'],
    };
    const service = {name: 'notes', title: '', type: 'docker', remotes: ['laptop'], publish: {hosts: ['notes.localhost']}};
    const remote = Object.assign({}, STATE.remotes[0], {kind: 'laptop', logline: {}});
    for (const [file, wanted] of Object.entries(says)) {
        assert.deepStrictEqual(await missing_said(file, Object.assign({}, STATE, {listen: {port: 80}, remotes: [], load_tests: []})), wanted, file);
        assert.deepStrictEqual(await missing_said(file, Object.assign({}, STATE, {listen: {port: 80}, remotes: [remote], services: [service], load_tests: []})), [], `${file} with both`);
    }
});

// What a new one's form says is missing, on one page, so every step is on it
async function missing_said(file, state)
{
    const component = (await import(path.join(PUBLIC, file))).default;
    const data = Object.assign({}, component, {
        data: function () {
            return Object.assign(component.data.call(this), {mode: 'page'});
        },
    });
    const app = createSSRApp(data, {state, forward: null, mount: null, rule: null, test: null, to: '', machine: '', service: ''});
    app.config.warnHandler = function () {};
    const html = await renderToString(app);
    return Array.from(html.matchAll(/<p[^>]*>(No (?:machine|service) yet\.[^<]*)<\/p>/g), v => v[1]);
}

async function form_drive(file, props)
{
    const component = (await import(path.join(PUBLIC, file))).default;
    return component_drive(component, Object.assign({state: STATE}, props));
}
