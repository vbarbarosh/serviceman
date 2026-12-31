const app_from_config = require('../src/main/src/helpers/app_from_config');
const assert = require('assert');
const config_from_json = require('../src/main/src/helpers/config_from_json');
const fs = require('fs');
const path = require('path');
const test = require('node:test');
const view_from_service = require('../src/main/src/helpers/view_from_service');

const PUBLIC = path.join(__dirname, '..', 'src', 'main', 'public');
const REMOTES = [{name: 'laptop', title: 'Laptop', phase: 'online'}, {name: 'server', title: 'Home server', phase: 'online'}];

// A program that installs itself, in a folder serviceman makes for it; one in a folder of its
// person's own; and a container
const MADE = {name: 'board', type: 'shell', remote: 'laptop', publish: {host: 'board.localhost', port: 8080}, command: 'npm start', lifecycle: {install: 'git clone https://github.com/you/app .'}};
const OWN = {name: 'notes', type: 'shell', remote: 'laptop', publish: {host: 'notes.localhost', port: 8081}, command: 'npm start', cwd: '/home/user/notes', lifecycle: {install: 'npm install'}};
const BOX = {name: 'box', type: 'docker', remote: 'laptop', publish: {host: 'box.localhost', port: 80}, image: 'demo/box'};

// Remove stops a program and deletes the folder serviceman made for it, with all that was
// written there. The page said "anything running keeps running" of every service.
test('Remove says what it does to a program, and that the folder made for it is deleted', async function () {
    const board = await form_of(MADE);
    assert.deepStrictEqual(board.remove_says, {
        idle: 'Takes it out of serviceman, stops it and deletes its folder on Laptop.',
        asked: 'Delete board? It stops, and its folder on Laptop is deleted with everything in it.',
        yes: 'Delete it',
    });
    const storing = await form_of(Object.assign({}, MADE, {volumes: [':/app/data'], lifecycle: {install: 'npm install', uninstall: 'dropdb board'}}));
    assert.strictEqual(storing.remove_says.asked, 'Delete board? It stops, its uninstall line runs, and its folder on Laptop is deleted with everything in it. What it stores, data/board, stays.');
    const anywhere = await form_of(Object.assign({}, MADE, {remote: undefined, remotes: ['laptop', 'server']}));
    assert.strictEqual(anywhere.remove_says.idle, 'Takes it out of serviceman, stops it and deletes its folder on the machine it runs on.');

    const notes = await form_of(OWN);
    assert.deepStrictEqual(notes.remove_says, {
        idle: 'Takes it out of serviceman and stops it. Its folder, /home/user/notes, stays.',
        asked: 'Forget notes? It stops, and nothing will start it again. Its folder, /home/user/notes, stays.',
        yes: 'Forget it',
    });
    const box = await form_of(BOX);
    assert.deepStrictEqual(box.remove_says, {
        idle: 'Takes it out of serviceman; anything running keeps running.',
        asked: 'Forget box? Anything running keeps running; nothing will start it again.',
        yes: 'Forget it',
    });
});

// With its machine away nothing can be stopped or deleted there: the page promised both
test('Remove says that nothing is stopped or deleted on a machine that is away', async function () {
    const remotes = [{name: 'laptop', title: 'Laptop', phase: 'offline'}];
    assert.deepStrictEqual((await form_of(MADE, undefined, 'lost', remotes)).remove_says, {
        idle: 'Takes it out of serviceman. Laptop is offline: nothing is stopped or deleted there.',
        asked: 'Forget board? Laptop is offline: nothing is stopped or deleted there. To stop it and delete its folder too, wait until Laptop is back.',
        yes: 'Forget it',
    });
    assert.strictEqual((await form_of(OWN, undefined, 'lost', remotes)).remove_says.asked, 'Forget notes? Laptop is offline: nothing is stopped or deleted there. To stop it too, wait until Laptop is back.');
    assert.strictEqual((await form_of(BOX, undefined, 'lost', remotes)).remove_says.idle, 'Takes it out of serviceman; anything running keeps running.');
});

// Another install line runs in the folder emptied for it, unless an update line is there to
// run in its place; the page said only "runs the old command until it restarts"
test('a changed install line says that the folder is emptied, and one that empties nothing does not', async function () {
    const emptied = 'At that start its folder on Laptop is emptied: everything in it goes.';
    const board = await form_of(MADE, {install: 'git clone https://github.com/you/fork .'});
    assert.strictEqual(board.save_way.says, 'board runs the old command until it restarts.');
    assert.strictEqual(board.save_way.warns, emptied);
    assert.strictEqual((await form_of(MADE, {install: 'npm ci'}, 'stopped')).save_way.warns, emptied);

    assert.strictEqual((await form_of(MADE, {command: 'npm run serve'})).save_way.warns, '', 'the same install line runs once');
    assert.strictEqual((await form_of(MADE, {install: 'npm ci', update: 'git pull'})).save_way.warns, '', 'its update line runs in place');
    assert.strictEqual((await form_of(OWN, {install: 'npm ci'})).save_way.warns, '', 'a folder somebody named is left as it is');
});

test('a new name or another machine says where what a program wrote in its folder stays', async function () {
    const renamed = await form_of(MADE, {name: 'pad'});
    assert.strictEqual(renamed.save_way.says, 'board stops; the next visit starts it as pad.');
    assert.strictEqual(renamed.save_way.warns, 'It installs itself again under that name: what it wrote in its folder on Laptop stays there, under the old one.');
    assert.strictEqual((await form_of(OWN, {name: 'pad'})).save_way.warns, '');
    const moved = await form_of(MADE, {places: [{key: 1, text: 'server'}]});
    assert.strictEqual(moved.save_way.says, 'board stops on Laptop, and the next visit starts it on Home server; what it kept stays on Laptop.');
});

// "It runs on Laptop until it restarts", the page said, and there it ran for good: a save that
// takes it off its machine stops it there, and one that leaves the machine on its list does not
test('a machine taken away stops it there at once, and one still on its list goes on running it', async function () {
    const always = await form_of(MADE, {places: [{key: 1, text: 'server'}], start: 'always'});
    assert.deepStrictEqual([always.save_way.says, always.save_way.restart], ['board stops on Laptop, and starts again on Home server; what it kept stays on Laptop.', false]);
    const listed = await form_of(OWN, {places: [{key: 1, text: 'server'}, {key: 2, text: 'laptop'}]});
    assert.deepStrictEqual([listed.save_way.says, listed.save_way.restart], ['notes runs on Laptop until it restarts, then on Home server.', true]);
    const asleep = await form_of(OWN, {places: [{key: 1, text: 'server'}]}, 'asleep');
    assert.strictEqual(asleep.save_way.says, 'notes is asleep: the next visit starts it with this on Home server.');
});

// Fetch again asks first only where the folder is emptied for it
test('the status says whether fetching a program again empties its folder', function () {
    const services = [MADE, Object.assign({}, MADE, {name: 'fork', publish: {host: 'fork.localhost', port: 8082}, lifecycle: {install: 'git clone x .', update: 'git pull'}}), OWN, BOX];
    const config = config_from_json({listen: {}, control: {host: 'serviceman.localhost'}, remotes: [{name: 'laptop', token: 'a'.repeat(32)}], services}, '/tmp');
    const app = app_from_config(config);
    assert.deepStrictEqual(app.services.map(v => [v.name, view_from_service(v, 0).installs, view_from_service(v, 0).fetch_empties]), [['board', true, true], ['fork', true, false], ['notes', true, false], ['box', false, false]]);
});

// The form of a service as its Settings opens it, by the page's own code: `change` is what was
// done to the fields of the open card, `stands` how the service stands, `remotes` the machines
// where they are not both online
async function form_of(entry, change, stands, remotes)
{
    const kept = ['./brought_from_forwards.js', './service_from_form.js', './secret_name_said.js', './secret_rows_write.js'];
    const text = fs.readFileSync(path.join(PUBLIC, 'service_form.js'), 'utf8');
    const names = [];
    const values = [];
    for (const [, name, from] of text.matchAll(/^import (\w+) from '([^']+)';$/gm)) {
        names.push(name);
        values.push(kept.includes(from) ? (await import(path.join(PUBLIC, from))).default : undefined);
    }
    const form = new Function(...names, `'use strict';\n${text.replace(/^import .*$/gm, '').replace(/^export default (\w+);$/m, 'return $1;')}`)(...values);
    const props = {original: JSON.parse(JSON.stringify(entry)), names: [], remotes: (remotes === undefined) ? REMOTES : remotes, tied: [], stands: (stands === undefined) ? 'up' : stands};
    const out = Object.assign({}, props);
    for (const [name, read] of Object.entries(form.computed)) {
        Object.defineProperty(out, name, {get: () => read.call(out)});
    }
    Object.assign(out, form.methods, form.data.call(out));
    if (change !== undefined) {
        out.draft = Object.assign(JSON.parse(JSON.stringify(out.model)), change);
    }
    return out;
}
