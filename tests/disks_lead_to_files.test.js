const assert = require('assert');
const component_drive = require('./component_drive.js');
const node_module = require('node:module');
const path = require('path');
const test = require('node:test');
const {pathToFileURL} = require('node:url');

const PUBLIC = path.join(__dirname, '..', 'src', 'main', 'public');

// The page imports a module's file by the name the server serves it at
node_module.registerHooks({
    resolve: function (specifier, context, next) {
        if (specifier === 'disks/disks.js') {
            return {url: 'data:text/javascript,export default {}', shortCircuit: true, format: 'module'};
        }
        return next(specifier, context);
    },
});

test('the address a row of a disk leads to is Files at that very file, whatever it is called', async function () {
    const {default: remote_disks} = await import(pathToFileURL(path.join(PUBLIC, 'remote_disks.js')));
    const tab = component_drive(remote_disks, {view: {name: 'vps1', phase: 'online', connected_at: 1, machine: {can: ['disk_list']}}});
    for (const file of ['/var/log/app.log', '/srv/a film, 50% & more #1?.mkv', '/srv/фото/a+b.raw', '/']) {
        const url = new URL(tab.files_at(file), 'http://serviceman.localhost');
        assert.strictEqual(url.pathname, '/remotes/vps1/files');
        assert.strictEqual(url.searchParams.get('path'), file);
    }
});
