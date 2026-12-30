const assert = require('assert');
const component_drive = require('./component_drive');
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

// The page of a compose folder gives it a database as an image's does; a folder stays its
// compose.yaml's, as its variables are env's
test('the page of a compose folder offers it a database alone, by the name it finds it at', async function () {
    const app_databases = (await import('../src/main/public/app_databases.js')).default;
    const service_variables = (await import('../src/main/public/service_variables.js')).default;
    const view = {name: 'shop', type: 'docker', image: null, socket: null, app_folder: null, remotes: ['vps1'], runs_in: 'container', auth: null};
    const servers = [{name: 'mysql-1', engine: 'mysql', version: '8.4', remote: 'vps1', title: 'vps1', phase: 'up', port: 41337, forwards: [], databases: [{name: 'shop', user: 'shop'}]}];
    const card = component_drive(service_variables, {view, entry: {name: 'shop', type: 'docker', cwd: '/srv/shop'}, stands: 'up'});
    assert.deepStrictEqual([card.kind, card.title, card.adds.map(v => v.label)], ['compose folder', 'Variables', ['Database']]);
    const [option] = app_databases(servers, view)[0].options;
    assert.deepStrictEqual([option.key, option.disabled, option.url], ['mysql-1/shop', false, 'mysql://shop:••••••••@serviceman-db-mysql-1:3306/shop'], 'by the server\'s name on the databases\' network');

    // What serviceman does not start is handed none
    const outside = component_drive(service_variables, {view: Object.assign({}, view, {type: 'external'}), entry: {name: 'shop', type: 'external'}, stands: 'served'});
    assert.deepStrictEqual([outside.takes_databases, outside.adds], [false, []]);
});
