const fs = require('fs');
const log_event = require('./log_event');
const path = require('path');

const KINDS = ['server', 'laptop', 'home'];

// What a machine is drawn as on the pages, as its Settings say: a server, a laptop or a home
// computer; a server until set. Kept in remote_kinds.json beside serviceman's other state.
//
// remote_kind_of(app, name)              one of remote_kind_of.KINDS
// remote_kind_of.set(app, name, kind)    set for every page and browser
function remote_kind_of(app, name)
{
    const kind = kinds_of(app)[name];
    return KINDS.includes(kind) ? kind : 'server';
}

remote_kind_of.KINDS = KINDS;

// Written whole and then moved in, so a crash never leaves half a file. The file of an earlier
// version goes then: what it held is in the new one
remote_kind_of.set = function (app, name, kind) {
    const kinds = Object.assign({}, kinds_of(app), {[name]: kind});
    const file = path.resolve(app.state_dir, 'remote_kinds.json');
    fs.mkdirSync(path.dirname(file), {recursive: true});
    fs.writeFileSync(`${file}.tmp`, `${JSON.stringify(kinds, null, 4)}\n`);
    fs.renameSync(`${file}.tmp`, file);
    fs.rmSync(path.resolve(app.state_dir, 'canvas.json'), {force: true});
    app.remote_kinds = kinds;
};

// Every kind set, by the machine's name, read the first time one is asked for
function kinds_of(app)
{
    if (app.remote_kinds === undefined) {
        app.remote_kinds = kinds_read(app, 'remote_kinds.json', v => v) || kinds_read(app, 'canvas.json', kinds_from_canvas) || {};
    }
    return app.remote_kinds;
}

// Null for no file, and for one that does not read: it is no reason to refuse to start
function kinds_read(app, name, kinds_from)
{
    const file = path.resolve(app.state_dir, name);
    try {
        return kinds_from(JSON.parse(fs.readFileSync(file, 'utf8')));
    }
    catch (error) {
        if (error.code !== 'ENOENT') {
            log_event(app, 'remote_kinds_read_error', {file, reason: error.message, then: 'each machine is drawn as a server'});
        }
        return null;
    }
}

// An earlier version kept them in canvas.json, {machines: {<name>: {kind}}}
function kinds_from_canvas(json)
{
    return Object.fromEntries(Object.entries(json.machines).map(v => [v[0], v[1].kind]));
}

module.exports = remote_kind_of;
