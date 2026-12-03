const assert = require('assert');
const docker_folder_env_from_picked = require('../src/main/src/helpers/docker_folder_env_from_picked');
const docker_folder_override_refusal = require('../src/main/src/helpers/docker_folder_override_refusal');
const test = require('node:test');

const BEGIN = '# serviceman: the databases picked in its Data tab, written at every start';
const END = '# serviceman: end';
const URL = 'mysql://shop:pw@serviceman-db-mysql-1:3306/shop';

// A docker folder's env takes the databases it picked in serviceman's block, and every line of
// the person's stays as it was, where it was
test('the databases picked go into a block of env, the rest of it as it was', function () {
    assert.strictEqual(docker_folder_env_from_picked('', {DATABASE_URL: URL}), `${BEGIN}\nDATABASE_URL="${URL}"\n${END}\n`, 'no env yet: it is made');
    assert.strictEqual(docker_folder_env_from_picked('TZ=UTC\n# a note\n', {DATABASE_URL: URL}), `TZ=UTC\n# a note\n${BEGIN}\nDATABASE_URL="${URL}"\n${END}\n`, 'the block goes at the end');
    assert.strictEqual(docker_folder_env_from_picked('TZ=UTC', {DATABASE_URL: URL}), `TZ=UTC\n${BEGIN}\nDATABASE_URL="${URL}"\n${END}\n`, 'a last line with no line break gets one before the block');
    const kept = `A=1\n${BEGIN}\nDATABASE_URL="old"\n${END}\nB=2\n`;
    assert.strictEqual(docker_folder_env_from_picked(kept, {DATABASE_URL: URL, COUCHDB_URL: 'http://admin:s@serviceman-db-couch-1:5984'}), `A=1\n${BEGIN}\nDATABASE_URL="${URL}"\nCOUCHDB_URL="http://admin:s@serviceman-db-couch-1:5984"\n${END}\nB=2\n`, 'the block is written over where it is');
    assert.strictEqual(docker_folder_env_from_picked(kept, {}), 'A=1\nB=2\n', 'no picks: the block goes, the rest stays');
    assert.strictEqual(docker_folder_env_from_picked(`${BEGIN}\nX="1"\n${END}\n`, {}), '', 'an env of the block alone is left empty');
});

test('env keeps what is not serviceman\'s byte for byte, and a value as compose reads it back', function () {
    assert.strictEqual(docker_folder_env_from_picked('A=1\r\nB=2', {}), 'A=1\r\nB=2', 'no picks and no block: as it was');
    assert.strictEqual(docker_folder_env_from_picked('', {}), '');
    assert.strictEqual(docker_folder_env_from_picked(`${BEGIN}\nX="1"\n${END}\nB=2`, {}), 'B=2', 'a last line of the person\'s keeps having no line break');
    assert.strictEqual(docker_folder_env_from_picked(`A=1\r\n${BEGIN}\r\nX="1"\r\n${END}\r\nB=2\r\n`, {}), 'A=1\r\nB=2\r\n', 'a block in a file of CRLF lines is found');
    assert.strictEqual(docker_folder_env_from_picked(`A=1\n${BEGIN}\nX="1"\n`, {}), 'A=1\n', 'a block whose end line was taken away runs to the end');
    assert.strictEqual(docker_folder_env_from_picked(`${BEGIN}\nX="1"\n${END}\nA=1\n${BEGIN}\nY="2"\n${END}\n`, {X: '3'}), `${BEGIN}\nX="3"\n${END}\nA=1\n`, 'two blocks become one, where the first was');
    assert.strictEqual(docker_folder_env_from_picked('', {DATABASE_URL: 'a"b$c\\d'}), `${BEGIN}\nDATABASE_URL="a\\"b$$c\\\\d"\n${END}\n`, 'quoted and escaped as compose_from_image.js writes the page\'s');
});

// serviceman's own compose.override.yaml says so on its first line; any other is the person's
test('a compose.override.yaml of the person\'s own refuses a database, serviceman\'s does not', function () {
    assert.strictEqual(docker_folder_override_refusal(null, '/srv/shop', 'vps1'), null, 'none there');
    assert.strictEqual(docker_folder_override_refusal('# Written by serviceman at every start, for the databases picked in its Data tab\nservices: {}\n', '/srv/shop', 'vps1'), null, 'serviceman\'s');
    assert.match(docker_folder_override_refusal('services:\n  web:\n    volumes: [./x:/x]\n', '/srv/shop', 'vps1'), /^\/srv\/shop on vps1 has a compose\.override\.yaml of its own: serviceman writes a picked database into one of that name and does not write over yours\./);
});

// The Data tab of a compose folder picks a database as an image's does; a folder stays its
// compose.yaml's, and the tab says what becomes of each
test('the Data tab of a compose folder offers Database and New database, and greys Folder', async function () {
    const tab = (await import('../src/main/public/app_data_tab.js')).default;
    const app = {name: 'shop', type: 'docker', image: null, socket: null, app_folder: null, remotes: ['vps1'], runs_in: 'container', auth: null, databases: [], folders: []};
    const servers = [{name: 'mysql-1', engine: 'mysql', version: '8.4', remote: 'vps1', title: 'vps1', phase: 'up', port: 41337, forwards: [], databases: [{name: 'shop', user: 'shop'}]}];
    const vm = vm_of(tab, {app, host: 'shop.localhost'}, {servers});
    assert.strictEqual(vm.kind, 'compose folder');
    assert.strictEqual(vm.takes_databases, true, 'Database and New database');
    assert.strictEqual(vm.pick_free.key, 'mysql-1/shop');
    assert.strictEqual(vm.url_of({server: 'mysql-1', database: 'shop', env: 'DATABASE_URL'}), 'mysql://shop:••••••••@serviceman-db-mysql-1:3306/shop', 'by the server\'s name on the databases\' network');
    assert.strictEqual(vm.started, false, 'Folder stays greyed');
    assert.strictEqual(vm.folder_none, 'its compose.yaml gives it its volumes: a folder goes in there');
    assert.strictEqual(vm.how, 'A database is written into its env, and it joins the databases\' network, at every start; picked while it runs, it starts again. A folder goes into its compose.yaml, as a volume.');
    const outside = vm_of(tab, {app: Object.assign({}, app, {type: 'external'}), host: 'shop.localhost'}, {servers});
    assert.strictEqual(outside.takes_databases, false);
    assert.strictEqual(outside.pick_title, 'serviceman does not start it, so it hands it no database');
});

// A component read through its own data, computed parts and methods, `this` the props and data;
// a browser that kept nothing for it
function vm_of(component, props, fields)
{
    const vm = Object.assign({}, props);
    const before = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
    try {
        Object.defineProperty(globalThis, 'localStorage', {configurable: true, get: () => ({getItem: () => null})});
        Object.assign(vm, component.data.call(vm), fields);
    }
    finally {
        if (before === undefined) {
            delete globalThis.localStorage;
        }
        else {
            Object.defineProperty(globalThis, 'localStorage', before);
        }
    }
    for (const [key, method] of Object.entries(component.methods)) {
        vm[key] = method.bind(vm);
    }
    for (const [key, computed] of Object.entries(component.computed)) {
        Object.defineProperty(vm, key, {get: () => computed.call(vm)});
    }
    return vm;
}
