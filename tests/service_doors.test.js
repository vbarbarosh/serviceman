const assert = require('assert');
const component_drive = require('./component_drive');
const component_live = require('../modules/data_browser/tests/component_live');
const path = require('path');
const test = require('node:test');
const {createSSRApp} = require('vue');
const {renderToString} = require('vue/server-renderer');

const PUBLIC = path.join(__dirname, '..', 'src', 'main', 'public');
const OPEN = {door: {mode: '0660', path: '/run/http.sock'}};

// A service's public addresses are the names machines' doors answer for it: its own rules, and
// its addresses under a rule of "*", which is every app's and changed on Doors
test('Public addresses: every name of the service, the wall in front, and how it stands', async function () {
    const page = await doors_of({
        services: [service('notes', {hosts: ['notes.example.com', 'notes.localhost/x']}), service('authwall'), service('shop')],
        remotes: [
            remote('vps1', {inbound: {'echo.example.com': {service: 'notes', auth: 'authwall'}, 'shop.example.com': 'shop', '*.example.com': '*', 'old.example.com': {service: 'notes', off: true}}}),
            remote('laptop', {phase: 'offline', inbound: {'*.other.com': 'notes'}}),
            remote('server', {machine: {door: null}, inbound: {'a.example.com': 'notes'}}),
            remote('desktop', {machine: {door: {mode: '0600', path: '/x'}}, inbound: {'b.example.com': 'notes'}}),
        ],
    });
    assert.deepStrictEqual(page.rows.map(v => [page.door_key(v), v.host, v.auth, v.state.text, v.state.tone, v.url]), [
        ['echo.example.com@vps1', 'echo.example.com', 'authwall', 'answers', 'run', 'https://echo.example.com'],
        ['*.example.com@vps1', 'notes.example.com', null, 'answers', 'run', 'https://notes.example.com'],
        ['old.example.com@vps1', 'old.example.com', null, 'set aside', 'idle', null],
        ['*.other.com@laptop', '*.other.com', null, 'machine offline', 'bad', null],
        ['a.example.com@server', 'a.example.com', null, 'no door yet', 'busy', 'https://a.example.com'],
        ['b.example.com@desktop', 'b.example.com', null, 'door not open', 'busy', 'https://b.example.com'],
    ]);
    assert.deepStrictEqual(page.rows.map(v => v.pattern), [null, '*.example.com', null, null, null, null], 'one is answered by the one rule for every app');

    // A name of its own is answered by one rule: its own there, or the first pattern it is under,
    // and one another service took is not this one's
    const hosts = ['a.x.example.com', 'b.example.com', 'c.example.com', 'd.example.com'];
    const many = await doors_of({services: [service('notes', {hosts})], remotes: [remote('vps1', {inbound: {'*.x.example.com': '*', '*.example.com': '*', 'b.example.com': 'shop', 'c.example.com': 'notes'}})]});
    assert.deepStrictEqual(many.rows.map(v => [v.host, v.pattern]), [['a.x.example.com', '*.x.example.com'], ['d.example.com', '*.example.com'], ['c.example.com', null]]);

    // The wall the service itself stands behind is asked at every address, whatever a rule says
    const walled = await doors_of({services: [service('notes', {auth: 'team'}), service('team')], remotes: [remote('vps1', {inbound: {'echo.example.com': {service: 'notes', auth: 'authwall'}}})]});
    assert.deepStrictEqual(walled.rows.map(v => v.auth), ['team']);
    assert.strictEqual(walled.is_none, false);
    assert.strictEqual((await doors_of({services: [service('notes')], remotes: []})).is_none, true, 'it answers nobody');
});

// All of it on one line: what works is a name alone, and what does not says why beside it
test('the addresses of a service read as one line, and a name that does not answer says why', async function () {
    const notes = service('notes', {hosts: ['notes.localhost'], publish: {hosts: ['notes.localhost']}, requests: 1200, inflight: 0});
    const vps1 = remote('vps1', {title: 'VPS in Frankfurt', inbound: {'notes.example.com': 'notes', 'old.example.com': {service: 'notes', off: true}}});
    const state = {listen: {port: 8080}, services: [notes], remotes: [vps1, remote('server', {machine: {door: null}, inbound: {'a.example.com': {service: 'notes', auth: 'authwall'}}})]};
    assert.strictEqual(await line_of(state), 'notes.localhost ↗ notes.example.com ↗ at VPS in Frankfurt old.example.com at VPS in Frankfurt set aside a.example.com ↗ at server no door yet behind authwall 1,200 requests');

    // Its own wall stands before every name, so no name says it again
    const walled = Object.assign({}, notes, {auth: 'team', requests: 1, inflight: 1});
    assert.strictEqual(await line_of(Object.assign({}, state, {services: [walled], remotes: [vps1]})), 'notes.localhost ↗ notes.example.com ↗ at VPS in Frankfurt old.example.com at VPS in Frankfurt set aside behind team 1 request, 1 now');
    assert.strictEqual(await line_of({listen: {port: 8080}, services: [service('tunnel')], remotes: []}), 'none: it only runs');
});

test('New address: the service is known, and its wall is the one there is unless another is picked', async function (t) {
    const state = {services: [service('notes'), service('authwall'), service('team')], remotes: [remote('vps1', {inbound: {'shop.example.com': 'shop', '*.example.com': '*', 'team.example.com': {service: 'team'}}}), remote('laptop')]};
    const writes = config_taken(t, [{name: 'vps1', token: 'x', inbound: state.remotes[0].inbound}, {name: 'laptop', token: 'y'}]);
    const {vm: form, emitted} = await form_live(t, {state, to: 'notes'});
    assert.deepStrictEqual([form.steps.map(v => v.name), form.service, form.auth, form.machine], [['Name', 'In front'], 'notes', 'authwall', '']);
    assert.deepStrictEqual(form.fronts.map(v => v.name), ['authwall', 'team'], 'not the service itself');

    // A name that door answers already is not taken over
    const said = [];
    for (const [host, machine] of [['', 'vps1'], ['echo.example.com', ''], ['Shop.example.com', 'vps1'], ['*.example.com', 'vps1'], ['team.example.com', 'vps1'], ['shop.example.com', 'laptop']]) {
        Object.assign(form, {host, machine});
        said.push(form.step_ok.why);
    }
    assert.deepStrictEqual(said, [
        'The name first',
        'The machine whose door answers it first',
        'The door of vps1 has it already, answered by shop',
        'The door of vps1 has it already, answered by the app whose address it is',
        'The door of vps1 has it already, answered by team',
        '',
    ]);
    Object.assign(form, {host: 'shop.example.com', machine: 'vps1'});
    await form.save();
    assert.deepStrictEqual([form.note, writes], ['The door of vps1 has it already, answered by shop', []]);

    form.host = 'Echo.example.com';
    form.keydown_enter();
    assert.strictEqual(form.step, 1);
    form.keydown_enter();
    await settle(form);
    assert.deepStrictEqual(writes, [['vps1', Object.assign({}, state.remotes[0].inbound, {'echo.example.com': {service: 'notes', auth: 'authwall'}})]]);
    assert.deepStrictEqual(emitted, [['saved', {machine: 'vps1', host: 'echo.example.com'}]]);
});

// The page that asks calls the form by its own name, in place of the one it has on Doors
test('New address: the form is called so on the page of a service', async function (t) {
    const page_under = (await import(path.join(PUBLIC, 'page_under.js'))).default;
    const service_doors = (await import(path.join(PUBLIC, 'service_doors.js'))).default;
    page_under.back_to(['addresses', 'new']);
    t.after(() => page_under.back_to([]));
    const state = {services: [service('notes')], remotes: [remote('vps1')]};
    const drawn = {};
    await renderToString(createSSRApp(service_doors, {view: state.services[0], state}), drawn);
    assert.strictEqual(page_under.title_of(['addresses', 'new']), 'New address');
    assert.doesNotMatch(drawn.teleports['#page-under'], /New door name/);
});

test('New address: with one machine it is picked, and a service behind a wall says which is asked', async function (t) {
    const {vm: form} = await form_live(t, {state: {services: [service('notes', {auth: 'team'}), service('team')], remotes: [remote('vps1')]}, to: 'notes'});
    assert.deepStrictEqual([form.machine, form.service_wall, form.front, form.auth], ['vps1', 'team', 'team', '']);
    const {vm: wall} = await form_live(t, {state: {services: [service('authwall')], remotes: []}, to: 'authwall'});
    assert.deepStrictEqual([wall.auth, wall.fronts], ['', []], 'a wall is not put behind itself');
});

test('A door name changed keeps its own name, and moves off the machine it was on', async function (t) {
    const state = {services: [service('notes'), service('shop')], remotes: [remote('vps1', {inbound: {'echo.example.com': 'notes', 'shop.example.com': 'shop'}}), remote('laptop')]};
    const writes = config_taken(t, [{name: 'vps1', inbound: state.remotes[0].inbound}, {name: 'laptop'}]);
    const {vm: form} = await form_live(t, {state, rule: {machine: 'vps1', host: 'echo.example.com', service: 'notes', off: true, said: null}});
    assert.deepStrictEqual([form.step_ok.ok, form.taken], [true, '']);
    form.host = 'shop.example.com';
    assert.strictEqual(form.step_ok.ok, false);
    Object.assign(form, {host: 'echo.example.com', machine: 'laptop'});
    await form.save();
    assert.deepStrictEqual(writes, [
        ['laptop', {'echo.example.com': {service: 'notes', off: true}}],
        ['vps1', {'shop.example.com': 'shop'}],
    ]);
});

function service(name, more)
{
    return Object.assign({name, title: name, auth: null, publish: {hosts: (more === undefined) ? [] : (more.hosts || [])}}, more);
}

function remote(name, more)
{
    return Object.assign({name, title: name, phase: 'online', machine: OPEN, doors: {wanted: 'a1', told: 'a1', error: null, peer: null}}, more);
}

async function doors_of(state)
{
    const service_doors = (await import(path.join(PUBLIC, 'service_doors.js'))).default;
    return component_drive(service_doors, {view: state.services[0], state});
}

// The first service's addresses as they are read
async function line_of(state)
{
    const service_doors = (await import(path.join(PUBLIC, 'service_doors.js'))).default;
    const html = await renderToString(createSSRApp(service_doors, {view: state.services[0], state}));
    return html.replace(/<!--[^]*?-->/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}

// The form of a door's name, its watchers running
async function form_live(t, props)
{
    const form = (await import(path.join(PUBLIC, 'door_form.js'))).default;
    const out = component_live(Object.assign({}, form, {mounted: undefined}), props);
    t.after(out.close);
    return out;
}

async function settle(form)
{
    while (form.busy) {
        await new Promise(v => setImmediate(v));
    }
}

// The config's machines as serviceman gives them; what is written of each, [name, inbound], in
// order, is the array given back
function config_taken(t, remotes)
{
    const out = [];
    t.mock.method(globalThis, 'fetch', async function (url, options) {
        if (url === '/api/v1/config') {
            return new Response(JSON.stringify({text: JSON.stringify({remotes})}), {status: 200});
        }
        const {remote: written} = JSON.parse(options.body);
        out.push([written.name, written.inbound]);
        return new Response('{}', {status: 200});
    });
    return out;
}
