const assert = require('assert');
const component_live = require('../../modules/data_browser/tests/component_live');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const story_rig = require('./story_rig');
const {describe, it} = require('node:test');

const PUBLIC = path.join(__dirname, '..', '..', 'src', 'main', 'public');

// See folder_of_a_copy_is_picked_on_the_machine_it_goes_to.md.
describe('The folder of a copy is picked on the machine it goes to | stories', function () {

    it('is found in the server\'s own folders, a slip in its name is said, and the photos land there', async function (t) {
        const remotes = ['laptop', 'server'].map(v => ({name: v, token: crypto.randomBytes(16).toString('hex')}));
        const rig = await story_rig(t, {
            listen: {host: '127.0.0.1', port: 0},
            control: {host: 'serviceman.localhost', port: 0},
            remotes,
            services: [],
        });
        for (const remote of remotes) {
            rig.machine_start({token: remote.token});
        }
        await rig.until(async () => (await rig.call('GET', '/api/v1/status')).body.remotes.every(v => v.phase === 'online'), 'both dial in');

        // Both machines are this computer here, a folder of the story for each
        const here = path.join(rig.dir, 'laptop');
        const there = path.join(rig.dir, 'server', 'srv');
        file_put(path.join(here, 'holiday', 'boat.jpg'), 'a boat');
        file_put(path.join(here, 'holiday', 'evening.jpg'), 'an evening');
        file_put(path.join(there, 'photos', '2025', 'snow.jpg'), 'snow');
        file_put(path.join(there, 'programs', 'read me.txt'), 'read me');

        // Copy to…: this machine's own folder first, then the server is picked
        const field = await field_open(t, rig, {modelValue: here, base: '/api/v1/remotes/laptop/fs', none_says: 'the copy makes it'});
        const {vm} = field;
        Object.assign(field.props, {base: '/api/v1/remotes/server/fs', where: 'Server'});
        await rig.until(() => vm.reading === false, 'the server lists its folder');
        for (const name of [`Up to ${rig.dir}`, 'server', 'srv']) {
            await vm.take(vm.rows.find(v => v.name === name));
            await rig.until(() => vm.reading === false, `the server lists ${name}`);
        }
        assert.deepStrictEqual([vm.title, vm.rows.map(v => v.name)], [`Folders in ${there} on Server`, [`Up to ${path.dirname(there)}`, 'photos', 'programs']]);

        // Written by heart, with a slip
        write(vm, `${there}/photoes`);
        await vm.$nextTick();
        assert.deepStrictEqual([vm.says, vm.marked], ['No folder in it is called photoes: the copy makes it.', null]);

        // Begun, and finished with Enter
        write(vm, `${there}/ph`);
        await vm.$nextTick();
        enter(vm);
        await rig.until(() => (vm.text === `${there}/photos/`) && (vm.reading === false), 'the server lists photos');
        assert.deepStrictEqual(vm.rows.map(v => v.name), [`Up to ${there}`, '2025']);

        // Enter again is Copy's
        enter(vm);
        assert.strictEqual(field.emitted.at(-1)[0], 'enter');
        const dir = field.emitted.filter(v => v[0] === 'update:modelValue').at(-1)[1];
        await copied(rig, {from: {disk: 'laptop', path: path.join(here, 'holiday')}, to: {disk: 'server', dir}});
        assert.deepStrictEqual(fs.readdirSync(there).sort(), ['photos', 'programs']);
        assert.deepStrictEqual(fs.readdirSync(path.join(there, 'photos')).sort(), ['2025', 'holiday']);
        assert.strictEqual(fs.readFileSync(path.join(there, 'photos', 'holiday', 'boat.jpg'), 'utf8'), 'a boat');
    });

});

function file_put(file, text)
{
    fs.mkdirSync(path.dirname(file), {recursive: true});
    fs.writeFileSync(file, text);
}

// The field of Copy to… alive as the page runs it, asking this story's serviceman
async function field_open(t, rig, props)
{
    const folder_field = (await import(path.join(PUBLIC, 'folder_field.js'))).default;
    t.mock.method(globalThis, 'fetch', async function (address) {
        const answer = await rig.call('GET', address);
        return {ok: answer.status === 200, status: answer.status, json: async () => answer.body};
    });
    const listens = {addEventListener: ignore, removeEventListener: ignore};
    const field = component_live(folder_field, props);
    Object.assign(globalThis, {document: listens, window: Object.assign({visualViewport: listens}, listens)});
    t.after(function () {
        field.close();
        delete globalThis.document;
        delete globalThis.window;
    });
    field.vm.$.refs = {input: Object.assign(new EventTarget(), {focus: ignore, setSelectionRange: ignore})};
    return field;
}

function write(vm, text)
{
    vm.typed({target: {value: text}});
}

function enter(vm)
{
    vm.key_input({key: 'Enter', isComposing: false, preventDefault: ignore, stopPropagation: ignore});
}

function ignore()
{
}

// One copy asked for as the page asks, and waited for
async function copied(rig, body)
{
    const made = await rig.call('POST', '/api/v1/transfers', body);
    assert.strictEqual(made.status, 200, JSON.stringify(made.body));
    let item = null;
    await rig.until(async function () {
        item = (await rig.call('GET', '/api/v1/transfers')).body.items.find(v => v.id === made.body.id);
        return ['ok', 'error'].includes(item.phase);
    }, 'the folder is copied', 30000);
    assert.deepStrictEqual([item.phase, item.said], ['ok', '']);
}
