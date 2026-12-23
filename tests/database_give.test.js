const assert = require('assert');
const component_live = require('../modules/data_browser/tests/component_live');
const path = require('path');
const test = require('node:test');
const {nextTick} = require('vue');

const PUBLIC = path.join(__dirname, '..', 'src', 'main', 'public');

// The apps a database can be given to, each with its reason when it cannot be: one on its machine
// reaches it, one on another only as a program there, with the port brought to it
test('the apps that reach a database are there to tick, the others say why not', async function (t) {
    const server = server_make();
    const page = await give_live(t, {server, database: server.databases[0], services: [
        service('shop', 'shell', 'vps2', 'machine'),
        service('thumbs', 'shell', 'vps2', 'machine'),
        service('box', 'docker', 'vps2', 'container'),
        service('reports', 'docker', 'vps1', 'container'),
        service('mail', 'shell', 'laptop', 'machine'),
        Object.assign(service('docs', 'files', '', null), {remotes: []}),
        Object.assign(service('wiki', 'external', '', null), {remotes: []}),
    ]});
    assert.deepStrictEqual(page.vm.cards.map(v => `${v.name}: ${v.disabled ? v.why : 'tick'} ${v.env}`), [
        'thumbs: tick MONGODB_URL',
        'reports: tick MONGODB_URL',
        'shop: has it already MONGODB_URL',
        'box: on vps2, in a container: a forward there is out of its reach MONGODB_URL',
        'mail: on laptop: its port is not brought there; + a machine under Reached from brings it MONGODB_URL',
        'docs: a page: nothing serviceman starts MONGODB_URL',
        'wiki: already running elsewhere: nothing serviceman starts MONGODB_URL',
    ]);
    page.props.server = server_make({forwards: [Object.assign({}, server.forwards[0], {off: true})]});
    await nextTick();
    assert.strictEqual(page.vm.cards.find(v => (v.name === 'thumbs')).why, 'on vps2: its forward there is set aside');
});

// Those to tick first, those that have it next, ticked and fixed under the name each finds it in,
// and the button says to whom it goes
test('what is ticked is what the button gives it to', async function (t) {
    const server = server_make();
    const database = Object.assign({}, server.databases[0], {envs: {shop: 'MONGODB_URL', mail: 'ORDERS_URL'}});
    const page = await give_live(t, {server, database, services: [service('shop', 'shell', 'vps1', 'machine'), service('thumbs', 'shell', 'vps1', 'machine'), service('mail', 'shell', 'laptop', 'machine'), service('reports', 'docker', 'vps1', 'container')]});
    assert.deepStrictEqual(page.vm.cards.map(v => `${v.name}: ${v.ticked ? 'ticked' : 'unticked'}${v.disabled ? ' fixed' : ''} ${v.env}`), [
        'thumbs: unticked MONGODB_URL',
        'reports: unticked MONGODB_URL',
        'shop: ticked fixed MONGODB_URL',
        'mail: ticked fixed ORDERS_URL',
    ]);
    assert.deepStrictEqual([page.vm.can_give, page.vm.give_label, page.vm.said], [false, 'Give it', 'Tick the apps to give it to']);
    page.vm.change_app('thumbs');
    page.vm.change_app('reports');
    assert.deepStrictEqual([page.vm.can_give, page.vm.give_label, page.vm.said], [true, 'Give it to 2 apps', 'thumbs, reports have it from their next start']);
    page.vm.change_app('reports');
    assert.deepStrictEqual([page.vm.give_label, page.vm.said], ['Give it to thumbs', 'thumbs has it from its next start']);

    // Given it meanwhile, on its Data tab: it is not given it again
    page.props.database = Object.assign({}, database, {envs: Object.assign({}, database.envs, {thumbs: 'MONGODB_URL'})});
    await nextTick();
    assert.deepStrictEqual([page.vm.picked, page.vm.can_give], [[], false]);

    // Its machine away: what is ticked stays, and waits
    page.props.database = database;
    page.props.server = server_make({online: false});
    await nextTick();
    assert.deepStrictEqual([page.vm.picked, page.vm.can_give, page.vm.said], [['thumbs'], false, 'vps1 is offline: it can be given once it is back']);
});

test('with nobody to give it to, it says how that is', async function (t) {
    const server = server_make();
    const page = await give_live(t, {server, database: server.databases[0], services: [service('shop', 'shell', 'vps1', 'machine')]});
    assert.strictEqual(page.vm.said, 'Every app that reaches it has it already');
    page.props.services = [service('mail', 'shell', 'laptop', 'machine')];
    await nextTick();
    assert.strictEqual(page.vm.said, 'No app reaches it now: each one says why');
    page.props.services = [];
    await nextTick();
    assert.deepStrictEqual([page.vm.cards, page.vm.said], [[], '']);
});

// Three ticked and the second refused: the first has it and is ticked no more, so the next try
// gives it to the two left and not to the first a second time
test('a refusal half way says who has it, and a try again gives it to nobody twice', async function (t) {
    const asks = [];
    let refused = 'reports';
    globalThis.fetch = async function (url, options) {
        if (url === '/api/v1/config') {
            return answer_make(200, {text: JSON.stringify({services: [{name: 'thumbs', databases: [{server: 'mysql-1', database: 'old', env: 'MONGODB_URL'}]}, {name: 'reports'}, {name: 'notes'}]})});
        }
        const name = url.split('/').pop();
        asks.push(`${options.method} ${name} ${JSON.parse(options.body).service.databases.at(-1).env}`);
        return (name === refused) ? answer_make(409, {error: 'reports is being changed'}) : answer_make(200, {});
    };
    t.after(function () {
        delete globalThis.fetch;
    });
    const server = server_make();
    const page = await give_live(t, {server, database: server.databases[1], services: ['thumbs', 'reports', 'notes'].map(v => service(v, 'shell', 'vps1', 'machine'))});
    for (const name of ['thumbs', 'reports', 'notes']) {
        page.vm.change_app(name);
    }
    await page.vm.click_give();
    assert.deepStrictEqual(asks.splice(0), ['PUT thumbs MONGODB_URL_2', 'PUT reports MONGODB_URL']);
    assert.strictEqual(page.vm.error, 'thumbs finds it in MONGODB_URL_2; then: reports is being changed');
    assert.deepStrictEqual([page.vm.picked, page.vm.busy, page.emitted], [['reports', 'notes'], false, [['changed']]]);
    refused = '';
    await page.vm.click_give();
    assert.deepStrictEqual(asks, ['PUT reports MONGODB_URL', 'PUT notes MONGODB_URL']);
    assert.deepStrictEqual(page.emitted.at(-1), ['given', 'reports finds it in MONGODB_URL; notes finds it in MONGODB_URL, from their next start.']);
});

async function give_live(t, props)
{
    const database_give = (await import(path.join(PUBLIC, 'database_give.js'))).default;
    const page = component_live(database_give, Object.assign({engine: 'MongoDB 8.0', env: 'MONGODB_URL'}, props));
    t.after(page.close);
    return page;
}

// A MongoDB on vps1, its port brought to vps2, orders given to shop, with changes
function server_make(changes)
{
    return Object.assign({
        name: 'mongodb-1',
        engine: 'mongodb',
        remote: 'vps1',
        title: 'vps1',
        online: true,
        phase: 'up',
        forwards: [{label: 'mongodb-1 → vps2', to: {remote: 'vps2', here: false, port: 27018, socket: null, host: null}, off: false}],
        databases: [{name: 'orders', apps: ['shop'], envs: {shop: 'MONGODB_URL'}, user: 'orders'}, {name: 'orders_test', apps: [], envs: {}, user: 'orders_test'}],
    }, changes);
}

// An app as the status says it: a program on a machine, a container, a page, an address running
function service(name, type, machine, runs_in)
{
    return {name, type, remotes: [machine], runs_in, app_folder: null, socket: null};
}

function answer_make(status, body)
{
    return {ok: (status < 300), status, json: async () => body};
}
