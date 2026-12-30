const assert = require('assert');
const path = require('path');
const test = require('node:test');

const PUBLIC = path.join(__dirname, '..', 'src', 'main', 'public');

async function page_crumbs_of()
{
    return (await import(path.join(PUBLIC, 'page_crumbs.js'))).default;
}

async function categories_of()
{
    return (await import(path.join(PUBLIC, 'categories.js')));
}

// A category's own page has only the first crumb: the category itself
test('a category page has no crumb after the first', async function () {
    const page_crumbs = await page_crumbs_of();
    assert.deepStrictEqual(page_crumbs({page: 'list', name: '', title: '', tab: ''}), []);
});

// Its tabs stand in a row under its name, the one open marked: a crumb for it would say it twice
test('a service and a machine are their name alone on any of their tabs, and the title of their page', async function () {
    const page_crumbs = await page_crumbs_of();
    for (const tab of ['overview', 'files', 'shell']) {
        assert.deepStrictEqual(page_crumbs({page: 'service', name: 'my-site', title: 'My site', tab}), [{label: 'My site', to: null}], tab);
        assert.deepStrictEqual(page_crumbs({page: 'remote', name: 'vps1', title: 'Hetzner, Falkenstein', tab}), [{label: 'Hetzner, Falkenstein', to: null}], tab);
    }
    assert.deepStrictEqual(page_crumbs({page: 'service', name: 'grafana', title: '', tab: 'logs'}), [{label: 'grafana', to: null}]);
    assert.deepStrictEqual(page_crumbs({page: 'remote', name: 'laptop', title: '', tab: 'settings'}), [{label: 'laptop', to: null}]);
});

// Remotes › vps1 › Docker: while a container of it is open the machine's tabs are not there, so the
// tab is a step of the way back; the Overview is the machine itself
test('a machine\'s tab is a crumb while something is open under it', async function () {
    const page_crumbs = await page_crumbs_of();
    assert.deepStrictEqual(page_crumbs({page: 'remote', name: 'vps1', title: 'Hetzner, Falkenstein', tab: 'docker', under: true}), [
        {label: 'Hetzner, Falkenstein', to: {page: 'remote', name: 'vps1', tab: 'overview'}},
        {label: 'Docker', to: null},
    ]);
    assert.deepStrictEqual(page_crumbs({page: 'remote', name: 'vps1', title: '', tab: 'overview', under: true}), [{label: 'vps1', to: null}]);
});

// Remotes › vps1 › Files › shop.db: a SQLite file browsed is under its machine's Files, which
// goes back to its folder
test('a SQLite file browsed is a crumb after its machine\'s Files', async function () {
    const page_crumbs = await page_crumbs_of();
    assert.deepStrictEqual(page_crumbs({page: 'remote', name: 'vps1', title: '', tab: 'files', file: 'shop.db'}), [
        {label: 'vps1', to: {page: 'remote', name: 'vps1', tab: 'overview'}},
        {label: 'Files', to: {page: 'remote', name: 'vps1', tab: 'files'}},
        {label: 'shop.db', to: null},
    ]);
    assert.deepStrictEqual(page_crumbs({page: 'remote', name: 'vps1', title: '', tab: 'files', file: ''}).map(v => v.label), ['vps1']);
});

// A tab the page does not know (an address from an older serviceman) is not a crumb of its own
test('a tab no tab bar has is left out, the item its last crumb', async function () {
    const page_crumbs = await page_crumbs_of();
    assert.deepStrictEqual(page_crumbs({page: 'remote', name: 'vps1', title: '', tab: 'data', under: true}), [{label: 'vps1', to: null}]);
});

test('a form is one crumb after its category', async function () {
    const page_crumbs = await page_crumbs_of();
    assert.deepStrictEqual(page_crumbs({page: 'new-service', name: '', title: '', tab: ''}), [{label: 'New service', to: null}]);
    assert.deepStrictEqual(page_crumbs({page: 'new-remote', name: '', title: '', tab: ''}), [{label: 'New remote', to: null}]);
    assert.deepStrictEqual(page_crumbs({page: 'new-database', name: '', title: '', tab: ''}), [{label: 'New database', to: null}]);
    assert.deepStrictEqual(page_crumbs({page: 'updates', name: '', title: '', tab: ''}), [{label: 'Updates', to: null}], 'Updates is a page of its own');
});

// Databases › orders: a database is its name; a server with none in it is the server's name
test('a database is one crumb, its name, or its server\'s when it has none', async function () {
    const page_crumbs = await page_crumbs_of();
    assert.deepStrictEqual(page_crumbs({page: 'database', name: 'postgresql-1', title: 'orders', tab: ''}), [{label: 'orders', to: null}]);
    assert.deepStrictEqual(page_crumbs({page: 'database', name: 'postgresql-1', title: '', tab: ''}), [{label: 'postgresql-1', to: null}]);
    assert.deepStrictEqual(page_crumbs({page: 'database', name: 'postgresql-1', title: 'orders', tab: 'browse'}), [
        {label: 'orders', to: {page: 'database', name: 'postgresql-1', tab: 'orders'}},
        {label: 'Browse', to: null, title: 'Browse orders'},
    ], 'its data browsed is under its page, and the head says whose it is');
});

// The first crumb's menu lists the seven the designer drew, in that order; every category has
// what Home draws, and a key the page and the server both know
test('the categories: seven in the menu, each with its name, words, icon and group', async function () {
    const {default: categories, HOME} = await categories_of();
    const menu = categories.filter(v => v.menu > 0).sort((a, b) => a.menu - b.menu).map(v => v.name);
    assert.deepStrictEqual(menu, ['Services', 'Databases', 'Remotes', 'Addresses', 'Shared folders', 'Secrets', 'Tokens']);
    assert.strictEqual(new Set(categories.map(v => v.key)).size, categories.length, 'no key twice');
    for (const item of [...categories, HOME]) {
        assert.match(item.key, /^[a-z-]+$/);
        assert.strictEqual((item.name !== '') && (item.says !== '') && (item.icon !== ''), true, `${item.key} says what it is`);
        assert.doesNotMatch(item.icon, /<script|on[a-z]+=/i, `${item.key}: an icon is shapes only`);
    }
    assert.strictEqual(categories.every(v => v.group !== ''), true);
});

// Home › Tokens › Laptop: the category is the way back to its list
test('a thing open under a category\'s list is a crumb of its own, where you are', async function () {
    const under_crumbs = await under_crumbs_of();
    assert.deepStrictEqual(under_crumbs([], under_of({k3v9: 'Laptop'}, ['k3v9'])), [{label: 'Laptop', to: null, title: 'Laptop'}]);
    assert.deepStrictEqual(under_crumbs([], under_of({}, [])), [], 'and none on the list itself');
});

// Home › Remotes › vps1 › Docker › web › Files: each step leads back to where it says, and the
// word of a list in the address (containers) is no crumb
test('a page under a thing leads back to it, to its list and to its machine', async function () {
    const under_crumbs = await under_crumbs_of();
    const trail = [{label: 'vps1', to: {page: 'remote', name: 'vps1', tab: 'overview'}}, {label: 'Docker', to: null}];
    const under = under_of({'containers/web': 'web', 'containers/web/files': 'Files'}, ['containers', 'web', 'files']);
    assert.deepStrictEqual(under_crumbs(trail, under), [
        {label: 'vps1', to: {page: 'remote', name: 'vps1', tab: 'overview'}},
        {label: 'Docker', to: {page: 'under', at: []}},
        {label: 'web', to: {page: 'under', at: ['containers', 'web']}},
        {label: 'Files', to: null, title: 'Files'},
    ]);
});

// The head on top said "Change" and "Browse" of a page, and not of what: the crumb alone may be as
// short as that
test('what the head calls a page may say more than its crumb', async function () {
    const under_crumbs = await under_crumbs_of();
    const under = Object.assign(under_of({k3v9: 'Laptop', 'k3v9/change': 'Change'}, ['k3v9', 'change']), {title_of: () => 'Change Laptop'});
    assert.deepStrictEqual(under_crumbs([], under).at(-1), {label: 'Change', to: null, title: 'Change Laptop'});

    const page_under = (await import(path.join(PUBLIC, 'page_under.js'))).default;
    page_under.name_set(['k3v9'], 'Laptop');
    page_under.name_set(['k3v9', 'change'], 'Change', 'Change Laptop');
    assert.deepStrictEqual([page_under.name_of(['k3v9', 'change']), page_under.title_of(['k3v9', 'change']), page_under.title_of(['k3v9'])], ['Change', 'Change Laptop', 'Laptop']);
    page_under.name_drop(['k3v9', 'change']);
    page_under.name_drop(['k3v9']);
    assert.strictEqual(page_under.title_of(['k3v9', 'change']), '');
});

// A link to a thing: its name is not known until its list is read, and one that is not on it has
// only its address to be called by
test('a thing being read is an ellipsis, one that is not there its address', async function () {
    const under_crumbs = await under_crumbs_of();
    assert.deepStrictEqual(under_crumbs([], under_of({}, ['k3v9'])), [{label: '…', to: null, title: '…'}]);
    assert.deepStrictEqual(under_crumbs([], Object.assign(under_of({}, ['k3v9']), {lost: true})), [{label: 'k3v9', to: null, title: 'k3v9'}]);
});

async function under_crumbs_of()
{
    return (await import(path.join(PUBLIC, 'under_crumbs.js'))).default;
}

// What is open under a list, as page_under keeps it: names by the address of each step
function under_of(names, at)
{
    function name_of(steps) {
        return names[steps.join('/')] || '';
    }
    return {at, lost: false, name_of, title_of: name_of};
}
