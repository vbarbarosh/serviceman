const assert = require('assert');
const component_drive = require('./component_drive');
const path = require('path');
const test = require('node:test');

const PUBLIC = path.join(__dirname, '..', 'src', 'main', 'public');
const WALLS = [{name: 'authwall', team: ''}];
const SHOP = {name: 'shop', title: 'Shop', auth: null, socket: null, remotes: ['laptop'], publish: {hosts: ['shop.localhost']}, runs_in: 'machine', type: 'shell'};

test('Settings: the name, the wall and the addresses go out in one Save, for the name it has then', async function (t) {
    const remotes = remotes_of({vps1: {'shop.example.com': 'shop', 'old.example.com': 'shop', 'notes.example.com': 'notes'}, laptop: {}});
    const page = await settings_of({app: SHOP, remotes});
    assert.deepStrictEqual([page.changed, page.rules.map(v => v.host), page.steps.map(v => v.name)], [false, ['shop.example.com', 'old.example.com'], ['Name', 'Sign-in', 'Public addresses']]);

    page.drop(page.rules[1]);
    Object.assign(page, {name: 'store', pick: 'authwall'});
    Object.assign(page.fresh, {host: 'https://New.example.com/x', machine: 'vps1', auth: ''});
    assert.strictEqual(page.host_after, 'store.localhost');
    assert.deepStrictEqual(page.written.map(v => `${v.host} ${v.says}`), ['shop.example.com through vps1', 'old.example.com taken away', 'new.example.com new, through vps1']);

    // The page hears how everything stands again and again, each time in rows made anew
    page.remotes = remotes_of({vps1: {'shop.example.com': 'shop', 'old.example.com': 'shop', 'notes.example.com': 'notes'}, laptop: {}});
    assert.deepStrictEqual(page.rules.map(v => page.is_gone(v)), [false, true]);

    const sent = config_taken(t, {services: [{name: 'shop', type: 'shell'}], remotes: [{name: 'vps1', inbound: {'shop.example.com': 'store', 'old.example.com': 'store', 'notes.example.com': 'notes'}}]});
    await page.save();
    assert.deepStrictEqual(sent, [
        ['/api/v1/services/shop', {service: {name: 'store', type: 'shell', auth: 'authwall'}}],
        ['/api/v1/remotes/vps1', {remote: {name: 'vps1', inbound: {'shop.example.com': 'store', 'notes.example.com': 'notes', 'new.example.com': {service: 'store', auth: 'authwall'}}}}],
    ]);
    assert.deepStrictEqual([page.note, page.bad, page.changed, page.emitted], ['store is saved', false, false, [['saved', 'store']]]);
});

test('Settings: an address nobody can be given is said under its box, and nothing is sent', async function (t) {
    const remotes = remotes_of({vps1: {'shop.example.com': 'shop', 'notes.example.com': 'notes', '*.example.com': '*'}, laptop: {}});
    const page = await settings_of({app: SHOP, remotes});
    const sent = config_taken(t, {services: [], remotes: []});
    const said = [];
    for (const [host, machine] of [['', ''], ['notes', 'vps1'], ['new.example.com', ''], ['Notes.example.com', 'vps1'], ['notes.example.com', 'laptop'], ['shop.example.com', 'vps1']]) {
        page.fresh = {host, machine, auth: ''};
        said.push(page.fresh_wrong);
    }
    assert.deepStrictEqual(said, [
        '',
        'notes is no address: a name such as notes.example.com',
        'Pick the machine whose door answers it',
        'The door of vps1 has it already, answered by notes',
        '',
        'The door of vps1 has it already, answered by shop',
    ]);

    await page.save();
    assert.deepStrictEqual([page.note, page.bad, sent, page.emitted], ['The door of vps1 has it already, answered by shop', true, [], []]);

    // Taken away here, it may be given again with another wall in front, in the one Save
    page.drop(page.rules[0]);
    assert.strictEqual(page.fresh_wrong, '');
    page.keep(page.rules[0]);
    assert.notStrictEqual(page.fresh_wrong, '');
});

// A door answers a name with the name's own rule, else with the first pattern the name is under: an
// address is said to come through a machine only where that rule is every app's
test('Settings: the addresses an app has as every app has are those its door gives it', async function () {
    const app = Object.assign({}, SHOP, {publish: Object.assign({}, SHOP.publish, {hosts: ['shop.example.com', 'shop.x.example.com', 'shop.localhost']})});
    async function given(inbound) {
        return (await settings_of({app, remotes: remotes_of({vps1: inbound})})).by_domain.map(v => v.host);
    }
    assert.deepStrictEqual(await given({'*.example.com': '*'}), ['shop.example.com', 'shop.x.example.com']);
    assert.deepStrictEqual(await given({'*.example.com': '*', 'shop.example.com': 'notes'}), ['shop.x.example.com'], 'another rule has the name');
    assert.deepStrictEqual(await given({'*.x.example.com': 'notes', '*.example.com': '*'}), ['shop.example.com'], 'a pattern before it has the name');
    assert.deepStrictEqual(await given({'*.example.com': 'notes'}), []);
});

test('Settings: an app on a socket has its place and its file too, and one behind the wall of every app says so', async function (t) {
    const app = Object.assign({}, SHOP, {socket: '/home/user/shop.sock', socket_said: '~/shop.sock', auth: 'authwall', auth_from: 'apps'});
    const page = await settings_of({app, remotes: remotes_of({laptop: {'shop.example.com': {service: 'shop', off: true}}})});
    assert.deepStrictEqual([page.steps.map(v => v.key), page.where, page.socket, page.pick, page.wall, page.changed], [['name', 'socket', 'wall', 'addresses'], 'laptop', '~/shop.sock', '', 'authwall', false]);
    assert.strictEqual(page.says_of(page.rules[0]), 'through laptop · behind authwall · set aside');

    const sent = config_taken(t, {services: [], remotes: []});
    Object.assign(page, {where: '', socket: ''});
    await page.save();
    assert.deepStrictEqual(sent, [['/api/v1/apps/shop/socket', {socket: 'data/sockets/shop.sock', remote: ''}]]);
});

test('Data: what an app can be given, each with why not where it cannot', async function () {
    const app_data_tab = (await import(path.join(PUBLIC, 'app_data_tab.js'))).default;
    const tab = component_drive(app_data_tab, {app: SHOP, host: 'shop.localhost'});
    tab.servers = [{name: 'db', engine: 'postgresql', version: '17', title: 'laptop', remote: 'laptop', phase: 'up', port: 5433, databases: [{name: 'shop', user: 'shop'}]}];
    assert.deepStrictEqual([tab.count, tab.adds.map(v => [v.key, v.off])], [0, [['database', false], ['new_database', false], ['folder', false], ['store', true], ['rest', false]]]);
    assert.match(tab.adds[3].why, /needs a wall in front of the app/);
    tab.click_add('new_database');
    assert.deepStrictEqual(tab.emitted, [['new_database', {given: ['shop'], remote: 'laptop'}]]);

    const page = component_drive(app_data_tab, {app: Object.assign({}, SHOP, {type: 'files', remotes: [], runs_in: null}), host: 'shop.localhost'});
    page.servers = [];
    assert.deepStrictEqual(page.adds.map(v => v.off), [true, true, true, true, false], 'a page has no program to read a variable');
    assert.ok(page.adds.every(v => (v.why !== '') && (v.says !== '')));
});

function remotes_of(doors)
{
    return Object.keys(doors).map(v => ({name: v, title: v, inbound: doors[v]}));
}

async function settings_of(props)
{
    const app_settings = (await import(path.join(PUBLIC, 'app_settings.js'))).default;
    return component_drive(app_settings, Object.assign({names: ['shop', 'notes', 'authwall'], host: 'shop.localhost', folder: 'data', walls: WALLS}, props));
}

// The config as serviceman gives it; what is written, [url, body] each in order, is the array
// given back
function config_taken(t, config)
{
    const out = [];
    t.mock.method(globalThis, 'fetch', async function (url, options) {
        if (url === '/api/v1/config') {
            return new Response(JSON.stringify({text: JSON.stringify(config)}), {status: 200});
        }
        out.push([url, JSON.parse(options.body)]);
        return new Response('{}', {status: 200});
    });
    return out;
}
