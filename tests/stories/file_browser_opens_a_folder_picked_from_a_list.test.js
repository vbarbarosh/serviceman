const assert = require('assert');
const component_drive = require('../component_drive');
const component_live = require('../../modules/data_browser/tests/component_live');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const story_rig = require('./story_rig');
const {describe, it} = require('node:test');

const PUBLIC = path.join(__dirname, '..', '..', 'src', 'main', 'public');

// See file_browser_opens_a_folder_picked_from_a_list.md.
describe('A file browser opens a folder picked from a list | stories', function () {

    it('goes to the photos by the server\'s own folders, and the app opens on them alone', async function (t) {
        const token = crypto.randomBytes(16).toString('hex');
        const rig = await story_rig(t, {
            listen: {host: '127.0.0.1', port: 0},
            control: {host: 'serviceman.localhost', port: 0},
            remotes: [{name: 'server', token}],
            services: [],
        });
        rig.machine_start({token});
        await rig.until(async () => (await rig.call('GET', '/api/v1/status')).body.remotes.every(v => v.phase === 'online'), 'the server dials in');

        // The server is this computer here, a folder of the story its disk
        const srv = path.join(rig.dir, 'srv');
        file_put(path.join(srv, 'photos', '2025', 'snow.jpg'), 'snow');
        file_put(path.join(srv, 'photos', '2026', 'boat.jpg'), 'a boat');
        file_put(path.join(srv, 'taxes', '2026.txt'), 'nobody\'s business');
        t.mock.method(globalThis, 'fetch', async function (address, options = {}) {
            const answer = await rig.call(options.method || 'GET', address, (options.body === undefined) ? undefined : JSON.parse(options.body));
            return {ok: answer.status < 400, status: answer.status, json: async () => answer.body, text: async () => JSON.stringify(answer.body)};
        });

        // Her server, a folder of the machine: the form as she filled it so far
        const form = component_drive(await page_import('app_file_browser_add.js'), {tiles: [{value: 'server', title: 'Server', away: false, icon: ''}], names: [], suffix: 'localhost'});
        Object.assign(form, {from: 'machine', step: 1, name: 'photos'});
        assert.deepStrictEqual(form.step_ok, {ok: false, why: 'A full path, like /srv/photos'});
        const {vm, emitted} = await field_open(t, {modelValue: form.path, base: form.files_base, use_row: true, full: true});

        // A file is no folder, and the form stays where it is
        write(vm, path.join(srv, 'taxes', '2026.txt'));
        await rig.until(() => vm.reading === false, 'the server lists her taxes');
        vm.list_close();
        await vm.$nextTick();
        Object.assign(form, {path: told(emitted, 'update:modelValue'), found: told(emitted, 'found')});
        assert.deepStrictEqual([form.path_says.tone, form.step_ok.ok], ['bad', false]);
        assert.match(form.path_says.text, /2026\.txt is a file: pick a folder$/);

        // One press each: up twice, into the photos, and Use
        write(vm, `${srv}/taxes/`);
        await rig.until(() => vm.reading === false, 'the server lists her taxes again');
        for (const name of [`Up to ${srv}`, 'photos']) {
            await vm.take(vm.rows.find(v => v.name === name));
            await rig.until(() => vm.reading === false, `the server lists ${name}`);
        }
        assert.deepStrictEqual(vm.rows.map(v => v.name), [`Use ${srv}/photos`, `Up to ${srv}`, '2025', '2026']);
        await vm.take(vm.rows[0]);
        assert.strictEqual(vm.open, false);
        Object.assign(form, {path: told(emitted, 'update:modelValue'), found: told(emitted, 'found')});
        assert.deepStrictEqual([form.path, form.path_says.tone, form.step_ok.ok], [path.join(srv, 'photos'), '', true]);

        await form.make();
        assert.deepStrictEqual([form.note, form.emitted.map(v => v[0])], ['', ['made']]);
        await rig.until(async () => (await rig.visit('photos.localhost', '/')).status === 200, 'the app opens');
        const listed = JSON.parse((await rig.visit('photos.localhost', '/api/files?path=')).body);
        assert.deepStrictEqual([listed.path, listed.items.map(v => v.name).sort()], ['/', ['2025', '2026']]);
        for (const beside of ['/../taxes', path.join(srv, 'taxes')]) {
            const refused = await rig.visit('photos.localhost', `/api/files?path=${encodeURIComponent(beside)}`);
            assert.ok(refused.status >= 400, `${beside}: ${refused.status} ${refused.body}`);
        }
    });

});

function file_put(file, text)
{
    fs.mkdirSync(path.dirname(file), {recursive: true});
    fs.writeFileSync(file, text);
}

async function page_import(name)
{
    return (await import(path.join(PUBLIC, name))).default;
}

// The field of the form alive as the page runs it
async function field_open(t, props)
{
    const listens = {addEventListener: ignore, removeEventListener: ignore};
    const field = component_live(await page_import('folder_field.js'), props);
    Object.assign(globalThis, {document: listens, window: Object.assign({visualViewport: listens}, listens)});
    t.after(function () {
        field.close();
        delete globalThis.document;
        delete globalThis.window;
    });
    field.vm.$.refs = {input: Object.assign(new EventTarget(), {focus: ignore, setSelectionRange: ignore})};
    return field;
}

// What the field told its form last by that name
function told(emitted, name)
{
    return emitted.filter(v => v[0] === name).map(v => v[1]).at(-1);
}

function write(vm, text)
{
    vm.typed({target: {value: text}});
}

function ignore()
{
}
