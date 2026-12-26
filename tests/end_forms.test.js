const assert = require('assert');
const component_drive = require('./component_drive');
const path = require('path');
const test = require('node:test');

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

async function form_drive(file, props)
{
    const component = (await import(path.join(PUBLIC, file))).default;
    return component_drive(component, Object.assign({state: STATE}, props));
}
