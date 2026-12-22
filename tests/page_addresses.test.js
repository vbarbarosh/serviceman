const app_from_config = require('../src/main/src/helpers/app_from_config');
const assert = require('assert');
const config_from_json = require('../src/main/src/helpers/config_from_json');
const fetch_host = require('./fetch_host');
const server_start = require('../src/main/src/helpers/server_start');
const test = require('node:test');

// Where the page's own code says what it pulls in: a line of its own at the file's top, or, for
// what is loaded only when it is needed, a call
const RE_IMPORT = /^import .*'([^'\n]+)';$|\bimport\('([^']+)'\)/gm;
const RE_IMPORT_MAP = /<script type="importmap">([\s\S]*?)<\/script>/;
const RE_MODULE_SCRIPT = /<script type="module" src="([^"]+)">/;

// A browser runs a file once for each address it is asked for by, `?v=` and all. Two addresses
// for one file are two copies of what it keeps: a module opened its page in a copy the page
// never read, and the click did nothing.
test('every file of the page has one address, whoever imports it', async function (t) {
    const app = app_from_config(config_from_json({
        listen: {host: '127.0.0.1', port: 0},
        control: {host: 'serviceman.localhost', port: 0},
        services: [],
    }, __dirname));
    const servers = await server_start(app);
    t.after(function () {
        for (const door of [servers.server, servers.control]) {
            door.close();
            door.closeAllConnections();
        }
    });
    const imports_by_address = await imports_read(servers.control.address().port);

    const addresses_by_file = {};
    for (const address of new Set([...imports_by_address.values()].flat())) {
        const file = new URL(address, 'http://page').pathname;
        addresses_by_file[file] = (addresses_by_file[file] || []).concat(address);
    }
    assert.deepStrictEqual(Object.values(addresses_by_file).filter(v => v.length > 1), []);

    // The walk went all the way: into the modules, and from them back to the page's own files
    for (const file of ['/page_under.js', '/modules/docker/docker.js', '/modules/volumes/volume_form.js']) {
        assert.ok(addresses_by_file[file], `${file} was not reached`);
    }
    const from_docker = imports_by_address.get(addresses_by_file['/modules/docker/docker.js'][0]);
    assert.ok(from_docker.includes(addresses_by_file['/page_under.js'][0]), from_docker.join('\n'));
});

// What each file of the page imports, by the address it is asked for by; the libraries, in
// /vendor, are not read
async function imports_read(port)
{
    const page = await text_read(port, '/');
    const names = JSON.parse(page.match(RE_IMPORT_MAP)[1]).imports;
    const first = page.match(RE_MODULE_SCRIPT)[1];
    const out = new Map([['/', [first]]]);
    const waiting = [first];
    while (waiting.length > 0) {
        const address = waiting.pop();
        if (out.has(address) || address.startsWith('/vendor/')) {
            continue;
        }
        const text = await text_read(port, address);
        const imported = [...text.matchAll(RE_IMPORT)].map(v => address_of(v[1] || v[2], address, names));
        out.set(address, imported);
        waiting.push(...imported);
    }
    return out;
}

async function text_read(port, address)
{
    const answer = await fetch_host({port, host: '127.0.0.1', path: address});
    assert.strictEqual(answer.status, 200, address);
    return answer.body;
}

// What an import asks the server for, as a browser works it out: a path from the file it stands
// in, or a name of the page's import map, whole or by its first part
function address_of(specifier, importer, names)
{
    if (/^\.{0,2}\//.test(specifier)) {
        const found = new URL(specifier, new URL(importer, 'http://page'));
        return `${found.pathname}${found.search}`;
    }
    if (names[specifier] !== undefined) {
        return names[specifier];
    }
    const folder = `${specifier.split('/')[0]}/`;
    assert.ok(names[folder], `${importer} imports ${specifier}, which the import map does not name`);
    return `${names[folder]}${specifier.slice(folder.length)}`;
}
