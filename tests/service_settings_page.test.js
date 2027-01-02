const assert = require('assert');
const component_drive = require('./component_drive');
const component_from_file = require('./component_from_file');
const component_live = require('../modules/data_browser/tests/component_live');
const test = require('node:test');
const timers = require('timers/promises');
const {createSSRApp, nextTick} = require('vue');
const {renderToString} = require('vue/server-renderer');

const NOTES = {name: 'notes', type: 'shell', remote: 'vps1', command: 'bin/run', cwd: '/srv/notes', env: {MODE: 'plain'}, publish: {host: 'notes.localhost', port: 8080}};
const GRAFANA = {name: 'grafana', type: 'docker', remote: 'vps1', image: 'grafana/grafana', publish: {host: 'grafana.localhost', port: 3000}};
const REMOTES = [{name: 'vps1', title: '', phase: 'online', tags: [], machine: {services: '/home/user/services', user: 'user'}}, {name: 'laptop', title: 'Laptop', phase: 'online', tags: [], machine: {services: '/home/user/services', user: 'user'}}];

test('what is changed stands in the bar by its label, and Cancel takes all of it back', async function (t) {
    door_as(t);
    const {vm} = await page_of(t, NOTES);
    assert.deepStrictEqual(vm.foot_changes, []);
    vm.more.policy = true;
    vm.m.port = '8090';
    vm.m.env[0].value = 'fast';
    vm.m.restart = 'always';
    vm.sleep_set('never');
    vm.cmd_text('bin/run --quiet');
    vm.row_add(vm.m.hosts, {text: 'notes.example.com'});
    assert.deepStrictEqual(vm.foot_changes, ['bin/run → bin/run --quiet', 'port 8080 → 8090', 'sleep after 10m → never', 'restart on failure → always', 'MODE changed', 'address notes.example.com added']);
    vm.cancel();
    assert.deepStrictEqual([vm.foot_changes, vm.m.port, vm.m.env[0].value, vm.cmd.text, vm.m.hosts.length], [[], '8080', 'plain', 'bin/run', 1]);
    assert.strictEqual(vm.more.policy, true, 'a card whose More was pressed stays so');

    // The time every service is given, pressed again, is no time of its own
    vm.sleep_set('1h');
    assert.deepStrictEqual(vm.foot_changes, ['sleep after 10m → 1h']);
    vm.sleep_set('10m');
    assert.deepStrictEqual([vm.foot_changes, vm.m.stop_after_idle], [[], '']);
});

test('Save writes all of it in one request, says Saved for a moment, and restarts what was asked to', async function (t) {
    const door = door_as(t);
    const page = await page_of(t, NOTES);
    const {vm} = page;
    t.mock.timers.enable({apis: ['setTimeout']});
    vm.m.title = 'My notes';
    vm.m.port = '8090';
    await vm.save(false);
    await settled();
    assert.deepStrictEqual(door.asked, [['PUT', '/api/v1/services/notes', Object.assign({}, NOTES, {title: 'My notes', publish: {host: 'notes.localhost', port: 8090}})]]);
    assert.deepStrictEqual([vm.foot_changes, vm.note, vm.saved_says, page.emitted], [[], '', 'Saved', [['saved', 'notes']]]);
    t.mock.timers.tick(2999);
    assert.strictEqual(vm.saved_says, 'Saved');
    t.mock.timers.tick(1);
    assert.strictEqual(vm.saved_says, '', 'it stands over what is under it');

    vm.m.port = '8091';
    await vm.save(true);
    await settled();
    assert.deepStrictEqual([vm.saved_says, page.emitted.slice(1)], ['Saved, restarting', [['saved', 'notes'], ['restart']]]);
    vm.m.port = '8092';
    await settled();
    assert.strictEqual(vm.saved_says, '', 'the next change is not saved');
});

// The status may have it before the answer is here, and the page that asked was found by its old name
// Save and restart came where Save was, and pushed it aside, as what was changed waits for a restart
test('Save stays where it is whatever was changed, Save and restart beside it', async function (t) {
    door_as(t);
    const page = await page_of(t, NOTES);
    async function acts_of(stands) {
        page.given.stands = stands;
        const html = await page_drawn(page);
        const bar = html.slice(html.indexOf('<div class="svc-foot-acts">'));
        return Array.from(bar.matchAll(/<button\b([^>]*)>([^<]*)<\/button>/g), v => `${v[2]}${/ class="primary"/.test(v[1]) ? ' *' : ''}${/ disabled/.test(v[1]) ? ' -' : ''}`);
    }
    page.vm.m.title = 'My notes';
    assert.deepStrictEqual(await acts_of('up'), ['Cancel', 'Save *', 'Save and restart -'], 'taken at once');
    page.vm.m.port = '8090';
    assert.deepStrictEqual(await acts_of('up'), ['Cancel', 'Save', 'Save and restart *'], 'taken at its next start');
    assert.deepStrictEqual(await acts_of('asleep'), ['Cancel', 'Save *', 'Save and restart -'], 'nothing runs');
});

test('a new name is told before it is sent, and told to be nothing when it is not taken', async function (t) {
    const door = door_as(t);
    const page = await page_of(t, NOTES);
    const {vm} = page;
    vm.m.name = 'journal';
    door.refused.service = 'journal: a service of that name is there';
    await vm.save(false);
    assert.deepStrictEqual([page.emitted, vm.foot_changes], [[['renaming', {from: 'notes', to: 'journal'}], ['renaming', null]], ['name notes → journal']]);
    door.refused.service = null;
    await vm.save(false);
    assert.deepStrictEqual([page.emitted.slice(2), door.asked[0].slice(0, 2)], [[['renaming', {from: 'notes', to: 'journal'}], ['saved', 'journal']], ['PUT', '/api/v1/services/notes']]);

    // Its secret was not taken, but the name was
    door.refused.secret = 'journal is busy taking its new version';
    vm.m.name = 'diary';
    vm.row_add(vm.m.secrets, {name: 'smtp', value: 'x', copy_from: '', kept: false, length: 0});
    await vm.save(false);
    assert.deepStrictEqual([page.emitted.slice(4), vm.foot_changes], [[['renaming', {from: 'journal', to: 'diary'}]], ['secret smtp added']]);
});

test('a Save that is refused leaves all that is typed, and says why until the next one', async function (t) {
    const door = door_as(t);
    const page = await page_of(t, NOTES);
    const {vm} = page;
    vm.m.port = '22';
    door.refused.service = 'notes: port 22 is taken by sshd on vps1';
    await vm.save(false);
    assert.deepStrictEqual([vm.foot_changes, vm.foot_says, vm.bad, vm.saving, page.emitted], [['port 8080 → 22'], door.refused.service, true, '', []]);
    door.refused.service = null;
    vm.m.port = '8090';
    await vm.save(false);
    assert.deepStrictEqual([vm.foot_changes, vm.foot_says, vm.bad], [[], '', false]);
});

// What went through is no change any more: only the one that did not is there to be saved again
test('a secret that serviceman does not take is the one change left', async function (t) {
    const door = door_as(t);
    const page = await page_of(t, NOTES);
    const {vm} = page;
    vm.m.port = '8090';
    vm.row_add(vm.m.secrets, {name: 'smtp', value: 'x', copy_from: '', kept: false, length: 0});
    door.refused.secret = 'notes is busy taking its new version';
    await vm.save(false);
    assert.deepStrictEqual([vm.foot_changes, vm.foot_says], [['secret smtp added'], 'Failed to save smtp: notes is busy taking its new version — rest saved']);
    assert.deepStrictEqual(page.emitted, [], 'read again now, the row would be gone');

    // The next one is not taken at all: nothing of it is saved
    door.refused.service = 'notes: port 22 is taken by sshd on vps1';
    vm.m.port = '22';
    await vm.save(false);
    assert.deepStrictEqual(vm.foot_changes, ['port 8090 → 22', 'secret smtp added']);
    vm.cancel();
    assert.deepStrictEqual([vm.foot_changes, vm.m.port, page.emitted], [[], '8090', [['saved', 'notes']]], 'and what was saved is read');
});

// It counted as saved, and was gone once the config was read again
test('what is typed while a save is on its way is a change still, once the save has landed', async function (t) {
    const door = door_as(t);
    const page = await page_of(t, NOTES);
    const {vm} = page;
    vm.m.port = '8090';
    vm.row_add(vm.m.secrets, {name: 'smtp', value: 'x', copy_from: '', kept: false, length: 0});
    const saving = vm.save(false);
    vm.m.port = '8091';
    vm.m.title = 'My notes';
    await saving;
    await settled();
    assert.strictEqual(door.asked[0][2].publish.port, 8090);
    assert.deepStrictEqual([vm.foot_changes, vm.saved_says, page.emitted], [['title none → My notes', 'port 8090 → 8091'], '', [['saved', 'notes']]]);
    assert.deepStrictEqual(vm.m.secrets.map(v => [v.name, v.value, v.kept]), [['smtp', '', true]], 'what was not typed over is as it was saved');
    vm.cancel();
    assert.deepStrictEqual([vm.foot_changes, vm.m.port], [[], '8090']);
});

test('a secret taken away is taken away by Save, and one that stays keeps its name', async function (t) {
    const door = door_as(t);
    door.kept.services = [{service: 'notes', name: 'smtp', length: 13}, {service: 'notes', name: 'credentials', length: 8}];
    const page = await page_of(t, NOTES);
    const {vm} = page;
    vm.row_drop(vm.m.secrets, vm.m.secrets[0]);
    vm.cancel();
    vm.m.title = 'My notes';
    await vm.save(false);
    assert.deepStrictEqual(door.secrets, [], 'it was put back before Save');
    vm.row_drop(vm.m.secrets, vm.m.secrets[0]);
    assert.deepStrictEqual(vm.foot_changes, ['secret smtp removed']);
    await vm.save(false);
    assert.deepStrictEqual([door.secrets, vm.foot_changes], [[{service: 'notes', name: 'smtp', value: ''}], []]);
    assert.match(await page_drawn(page), /<input value="credentials" class="name-field" [^>]*readonly/);
});

test('read again, it keeps what is typed and takes the rest', async function (t) {
    door_as(t);
    const page = await page_of(t, NOTES);
    const {vm} = page;
    vm.m.port = '8090';
    vm.cmd_text('bin/run --quiet');
    page.props.original = Object.assign({}, NOTES, {title: 'Read again', env: {MODE: 'plain', SIZE: 'a4'}, github: 'https://github.com/you/notes'});
    await settled();
    assert.deepStrictEqual([vm.m.title, vm.m.env.map(v => v.name), vm.m.port, vm.cmd.text], ['Read again', ['MODE', 'SIZE'], '8090', 'bin/run --quiet']);
    assert.deepStrictEqual(vm.foot_changes, ['bin/run → bin/run --quiet', 'port 8080 → 8090']);
    assert.strictEqual(vm.entry_of(vm.m).github, 'https://github.com/you/notes', 'what it does not show is not lost');
});

test('a card has in sight what is set, and the rest once its More is pressed', async function (t) {
    door_as(t);
    const {vm} = await page_of(t, Object.assign({}, NOTES, {lifecycle: {install: 'npm ci'}, policy: {start_tries: 5}}));
    const asked = [['runs', 'install'], ['runs', 'update'], ['policy', 'start_tries'], ['policy', 'stop_timeout']];
    assert.deepStrictEqual(asked.map(v => vm.is_shown(...v)), [true, false, true, false]);
    vm.m.install = '';
    assert.strictEqual(vm.is_shown('runs', 'install'), true, 'it does not go from under the cursor as it is emptied');
    vm.more.runs = true;
    assert.deepStrictEqual(asked.map(v => vm.is_shown(...v)), [true, true, true, false]);

    // bin/configure and bin/build are how every app folder is set up, set by nobody
    const app_setup_line = (await import('../src/main/public/app_setup_line.js')).default;
    const app = (await page_of(t, Object.assign({}, NOTES, {lifecycle: {install: app_setup_line}}))).vm;
    assert.strictEqual(app.is_shown('runs', 'install'), false);
});

test('with no folder of its own, a program says the one it is in', async function (t) {
    door_as(t);
    const {cwd: _, ...entry} = NOTES;
    assert.strictEqual((await page_of(t, entry)).vm.folder_own, '/home/user/services', 'the one of all that name none');
    const page = await page_of(t, Object.assign({}, entry, {lifecycle: {install: 'npm ci'}}));
    assert.strictEqual(page.vm.folder_own, 'new folder');
    page.props.runs_in = 'notes';
    await settled();
    assert.strictEqual(page.vm.folder_own, '/home/user/services/notes');
});

test('Docker pressed asks for its image, and the remote pressed again puts it back as it was', async function (t) {
    door_as(t);
    const vm = component_drive(await component_from_file('service_form.js', 'service_form'), given_of(NOTES));
    const focused = [];
    vm.$nextTick = async function (then) {
        then();
    };
    vm.$el = {querySelector: v => ({focus: () => focused.push(v), scrollIntoView: function () {}, matches: () => true})};
    assert.strictEqual(vm.way_on('image'), false);
    vm.way_set('image', true);
    assert.deepStrictEqual([vm.way_on('image'), focused, vm.foot_changes], [true, ['#set-image'], []]);
    vm.tried = true;
    assert.strictEqual(vm.problems.image, 'Image required');
    vm.m.image = 'node:26-alpine';
    assert.deepStrictEqual([vm.foot_changes, vm.problems.image], [['image none → node:26-alpine'], undefined]);
    vm.way_set('image', false);
    assert.deepStrictEqual([vm.way_on('image'), vm.foot_changes], [false, []]);
    vm.way_set('image', true);
    assert.strictEqual(vm.m.image, 'node:26-alpine', 'what was typed is there again');
});

// The new row stood under the window, and the cursor nowhere
test('+ gives a row to type in, in sight and with the cursor, one empty row at a time', async function () {
    const vm = component_drive(await component_from_file('service_form.js', 'service_form'), given_of(NOTES));
    const shown = [];
    globalThis.CSS = {escape: v => String(v)};
    vm.$nextTick = async function () {};
    vm.$el = {
        querySelector: function (selector) {
            return {scrollIntoView: () => shown.push(selector), querySelector: v => ({focus: () => shown.push(v)})};
        },
    };
    vm.row_begin(vm.m.env, {name: '', value: ''});
    vm.row_begin(vm.m.env, {name: '', value: ''});
    await nextTick();
    assert.deepStrictEqual([vm.m.env.length, vm.foot_changes], [2, []], 'an empty row is no change');
    const at = `[data-row="${vm.m.env[1].key}"]`;
    assert.deepStrictEqual(shown, [at, 'input, select', at, 'input, select']);
});

// It comes with the first letter, at the foot of the window; on a phone it came over the value under
// the name being typed
test('the row typed into goes above the bar that comes over it, and stays where it is clear of it', async function () {
    const {watch} = await component_from_file('service_form.js', 'service_form');
    const vm = component_drive(await component_from_file('service_form.js', 'service_form'), given_of(NOTES));
    const shown = [];
    let bottom = 860;
    let height = 60;
    let is_pair = false;

    // What it says of a move, and how many moves there were by then
    const told = [];
    function dispatchEvent(event) {
        told.push([event.type, shown.length]);
    }
    vm.$nextTick = async function (then) {
        if (then !== undefined) {
            then();
        }
    };
    vm.$el = {
        querySelector: function (selector) {
            const box = (selector === '.svc-set-bar') ? {top: 900 - height, height} : {bottom};
            const row = {getBoundingClientRect: () => ({bottom: box.bottom + 40}), dispatchEvent, scrollIntoView: () => shown.push(['row', bottom, vm.bar_height])};
            return {getBoundingClientRect: () => box, dispatchEvent, scrollIntoView: () => shown.push([bottom, vm.bar_height]), closest: v => ((is_pair && (v === '[data-row]')) ? row : null)};
        },
    };
    vm.saved_says = 'Saved';
    watch['foot_changes.length'].call(vm, 1);
    await settled();
    assert.deepStrictEqual([shown, vm.saved_says], [[[860, 60]], '']);
    bottom = 830;
    watch['foot_changes.length'].call(vm, 2);
    await settled();
    assert.strictEqual(shown.length, 1);
    height = 136;
    watch['foot_changes.length'].call(vm, 3);
    await settled();
    assert.deepStrictEqual(shown.slice(1), [[830, 136]], 'its changes take a few lines on a phone');

    // Lower again, it keeps the room it had: the page's end does not come nearer under the reader
    height = 60;
    is_pair = true;
    watch['foot_changes.length'].call(vm, 2);
    await settled();
    assert.deepStrictEqual(shown.slice(2), [['row', 830, 136]], 'a name with its value under it');
    assert.deepStrictEqual(told, [['place_moved', 0], ['place_moved', 1], ['place_moved', 2]], 'each said before it, or press_keep puts it back');
});

test('what starts with serviceman never sleeps, and its Settings say so where the others say when', async function (t) {
    door_as(t);
    const {vm} = await page_of(t, Object.assign({}, NOTES, {policy: {start: 'always', stop_after_idle: '30m'}}));
    const why = 'Always on';
    function shown() {
        return [vm.sleeps_now, vm.sleep_options.map(v => [v.label, v.disabled, v.title])];
    }
    assert.deepStrictEqual(shown(), ['never', [['5m', true, why], ['10m', true, why], ['30m', true, why], ['1h', true, why], ['Never', undefined, undefined]]]);
    vm.sleep_set('never');
    assert.deepStrictEqual(vm.foot_changes, [], 'it is never already');

    vm.m.start = 'on_demand';
    assert.deepStrictEqual(shown(), ['30m', [['5m', undefined, undefined], ['10m', undefined, 'Default'], ['30m', undefined, undefined], ['1h', undefined, undefined], ['Never', undefined, undefined]]]);
});

// An example of a command stood there as one that is set would
test('a field that may be left empty says what holds then, not an example', async function (t) {
    door_as(t);
    const page = await page_of(t, Object.assign({}, NOTES, {publish: {host: 'notes.localhost'}}));
    page.vm.more.runs = true;
    const drawn = await page_drawn(page);
    const said = Object.fromEntries(['port', 'redirect', 'install', 'update', 'stop', 'uninstall'].map(v => [v, drawn.match(new RegExp(`id="set-${v}"[^>]* placeholder="([^"]*)"`))[1]]));
    assert.deepStrictEqual(said, {port: 'none', redirect: 'none', install: 'none', update: 'none', stop: 'none', uninstall: 'none'});
});

test('Remove… is asked in sight, with its answers', async function () {
    const vm = component_drive(await component_from_file('service_form.js', 'service_form'), given_of(NOTES));
    const shown = [];
    vm.$nextTick = async function () {};
    vm.$el = {querySelector: v => ({scrollIntoView: vv => shown.push([v, vv.block, vm.removing])})};
    await vm.remove_ask();
    assert.deepStrictEqual(shown, [['#svc-remove', 'nearest', true]]);
});

// What stands there at rest is labels, fields and buttons
test('Settings at rest say nothing in sentences, whatever the service is', async function (t) {
    door_as(t);
    const kinds = {
        app: NOTES,
        inside: Object.assign({}, NOTES, {image: 'node:26-alpine'}),
        image: GRAFANA,
        folder: {name: 'shop', type: 'docker', remote: 'vps1', cwd: '/srv/shop', publish: {host: 'shop.localhost', port: 8080}},
        running: {name: 'router', type: 'external', upstream: '192.0.2.1:80', publish: {host: 'router.localhost'}},
        socket: {name: 'agency', type: 'external', remote: 'vps1', socket: '~/agency.sock', publish: {host: 'agency.localhost'}},
        files: {name: 'games', type: 'files', publish: {host: 'games.localhost'}},
    };
    for (const [kind, entry] of Object.entries(kinds)) {
        const drawn = await page_drawn(await page_of(t, entry));
        assert.ok(drawn.includes('id="svc-runs"') && drawn.includes('>Remove…</button>'), kind);
        assert.deepStrictEqual(drawn.match(/<p\b[^>]*>[^]*?<\/p>/g) || [], [], kind);
        assert.strictEqual(drawn.includes('svc-set-bar'), false, `${kind}: the bar comes with the first change`);
    }
});

test('what is wrong is said under its field alone, and the bar says it only where no field does', async function (t) {
    const door = door_as(t);
    const page = await page_of(t, NOTES);
    const {vm} = page;
    vm.m.name = 'My notes';
    const drawn = await page_drawn(page);
    assert.strictEqual(drawn.split('a-z 0-9 - _, starting with').length, 2);
    assert.match(drawn, /<input id="set-name"[^>]*class="[^"]*\bwrong\b/);
    assert.match(drawn, /1 change:<\/b>[^]*<code>name notes → My notes<\/code>/);
    await vm.save(false);
    assert.deepStrictEqual([door.asked, vm.foot_says], [[], 'a-z 0-9 - _, starting with a letter or a digit'], 'nothing is drawn here to say it');
});

// serviceman's answers for one test. asked: what was written of the service, [method, address, service];
// secrets: what was written of its secrets; kept: those it has; refused: its words when it does not
// take the service itself, or a secret of it
function door_as(t)
{
    const asked = [];
    const kept = {services: []};
    const refused = {service: null, secret: null};
    const secrets = [];
    t.mock.method(globalThis, 'fetch', async function (address, options) {
        const {method, body} = Object.assign({method: 'GET'}, options);
        if (address.startsWith('/api/v1/services/')) {
            if (refused.service !== null) {
                return Response.json({error: refused.service}, {status: 409});
            }
            asked.push([method, address, JSON.parse(body).service]);
        }
        if ((address === '/api/v1/secrets') && (method === 'POST')) {
            if (refused.secret !== null) {
                return Response.json({error: refused.secret}, {status: 409});
            }
            const {service, name, value} = JSON.parse(body);
            secrets.push({service, name, value});
        }
        return Response.json({ok: true, global: [], services: kept.services, env: [], ports: []});
    });
    return {asked, kept, refused, secrets};
}

function given_of(entry)
{
    return {original: entry, remotes: REMOTES, names: [entry.name], walls: [], tied: [], forward_labels: [], start: '', port: 3000, redir: null, stands: 'asleep'};
}

// The Settings of a service, alive, once what is kept for it is known
async function page_of(t, entry)
{
    const props = given_of(entry);
    const out = component_live(await component_from_file('service_form.js', 'service_form'), props);
    t.after(out.close);
    await settled();
    out.given = props;
    return out;
}

// ...as it is drawn with what the live one holds now
async function page_drawn(page)
{
    await nextTick();
    const component = Object.assign({}, await component_from_file('service_form.js', 'service_form'), {created: undefined, watch: undefined, unmounted: undefined, data: () => Object.assign({}, page.vm.$data)});
    const app = createSSRApp(component, page.given);

    // The File Manager's folder field, which only the page's import map finds, is not drawn
    app.config.warnHandler = function () {};
    return (await renderToString(app)).replace(/<!--[^]*?-->/g, '');
}

async function settled()
{
    for (let i = 0; i < 5; i++) {
        await timers.setImmediate();
    }
    await nextTick();
}
