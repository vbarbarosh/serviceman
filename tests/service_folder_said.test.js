const app_from_config = require('../src/main/src/helpers/app_from_config');
const assert = require('assert');
const component_drive = require('./component_drive');
const component_from_file = require('./component_from_file');
const config_from_json = require('../src/main/src/helpers/config_from_json');
const test = require('node:test');
const view_from_service = require('../src/main/src/helpers/view_from_service');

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
        idle: 'Stopped and removed, folder deleted',
        asked: 'Delete board? Stops. Its folder is deleted with everything inside.',
        yes: 'Delete',
    });
    const storing = await form_of(Object.assign({}, MADE, {volumes: [':/app/data'], lifecycle: {install: 'npm install', uninstall: 'dropdb board'}}));
    assert.strictEqual(storing.remove_says.asked, 'Delete board? Stops, runs the uninstall command. Its folder is deleted with everything inside. data/board stays.');

    const notes = await form_of(OWN);
    assert.deepStrictEqual(notes.remove_says, {
        idle: 'Stopped and removed from serviceman. /home/user/notes stays.',
        asked: 'Remove notes? Stops. /home/user/notes stays.',
        yes: 'Remove',
    });
    const box = await form_of(BOX);
    assert.deepStrictEqual(box.remove_says, {
        idle: 'Removed from serviceman. Processes keep running',
        asked: 'Remove box? Processes keep running',
        yes: 'Remove',
    });

    // The forwards that are part of it go with it
    const tied = ['notes', 'notes-2'].map(v => ({label: v, from: {remote: 'laptop', port: 8081}, to: {remote: 'server', socket: `~/${v}.sock`}, service: 'notes'}));
    assert.strictEqual((await form_of(OWN, undefined, 'up', undefined, tied)).remove_says.asked, 'Remove notes and 2 forwards? Stops. /home/user/notes stays.');
});

// With its machine away nothing can be stopped or deleted there: the page promised both
test('Remove says that nothing is stopped or deleted on a machine that is away', async function () {
    const remotes = [{name: 'laptop', title: 'Laptop', phase: 'offline'}];
    assert.deepStrictEqual((await form_of(MADE, undefined, 'lost', remotes)).remove_says, {
        idle: 'Removed from serviceman. Machine offline: not stopped, not deleted',
        asked: 'Remove board? Machine offline: not stopped, not deleted',
        yes: 'Remove',
    });
    assert.strictEqual((await form_of(OWN, undefined, 'lost', remotes)).remove_says.asked, 'Remove notes? Machine offline: not stopped, not deleted');
    assert.strictEqual((await form_of(BOX, undefined, 'lost', remotes)).remove_says.idle, 'Removed from serviceman. Processes keep running');
});

// Another install line runs in the folder emptied for it, unless an update line is there to
// run in its place; the page said only "runs the old command until it restarts"
test('a changed install line says that the folder is emptied, and one that empties nothing does not', async function () {
    const emptied = 'Empties its folder at the next start';
    const board = await form_of(MADE, {install: 'git clone https://github.com/you/fork .'});
    assert.strictEqual(board.save_way.says, 'Old settings until restart');
    assert.strictEqual(board.save_way.warns, emptied);
    assert.strictEqual((await form_of(MADE, {install: 'npm ci'}, 'stopped')).save_way.warns, emptied);

    assert.strictEqual((await form_of(MADE, {command: 'npm run serve'})).save_way.warns, '', 'the same install line runs once');
    assert.strictEqual((await form_of(MADE, {install: 'npm ci', update: 'git pull'})).save_way.warns, '', 'its update line runs in place');
    assert.strictEqual((await form_of(OWN, {install: 'npm ci'})).save_way.warns, '', 'a folder somebody named is left as it is');
});

test('a new name or another machine says where what a program wrote in its folder stays', async function () {
    const renamed = await form_of(MADE, {name: 'pad'});
    assert.strictEqual(renamed.save_way.says, 'Stops. Starts as pad on the next request');
    assert.strictEqual(renamed.save_way.warns, 'Reinstalls as pad. Files in the old folder stay');
    assert.strictEqual((await form_of(OWN, {name: 'pad'})).save_way.warns, '');
    const moved = await form_of(MADE, {places: [{key: 1, text: 'server'}]});
    assert.strictEqual(moved.save_way.says, 'Stops on Laptop, starts on the next request on Home server; data stays on Laptop');
});

// "It runs on Laptop until it restarts", the page said, and there it ran for good: a save that
// takes it off its machine stops it there, and one that leaves the machine on its list does not
test('a machine taken away stops it there at once, and one still on its list goes on running it', async function () {
    const always = await form_of(MADE, {places: [{key: 1, text: 'server'}], start: 'always'});
    assert.deepStrictEqual([always.save_way.says, always.save_way.restart], ['Stops on Laptop, restarts on Home server; data stays on Laptop', false]);
    const listed = await form_of(OWN, {places: [{key: 1, text: 'server'}, {key: 2, text: 'laptop'}]});
    assert.deepStrictEqual([listed.save_way.says, listed.save_way.restart], ['Old settings until restart on Home server', true]);
    const asleep = await form_of(OWN, {places: [{key: 1, text: 'server'}]}, 'asleep');
    assert.strictEqual(asleep.save_way.says, 'Applied on the next start on Home server');
});

// Fetch again asks first only where the folder is emptied for it
test('the status says whether fetching a program again empties its folder', function () {
    const services = [MADE, Object.assign({}, MADE, {name: 'fork', publish: {host: 'fork.localhost', port: 8082}, lifecycle: {install: 'git clone x .', update: 'git pull'}}), OWN, BOX];
    const config = config_from_json({listen: {}, control: {host: 'serviceman.localhost'}, remotes: [{name: 'laptop', token: 'a'.repeat(32)}], services}, '/tmp');
    const app = app_from_config(config);
    assert.deepStrictEqual(app.services.map(v => [v.name, view_from_service(v, 0).installs, view_from_service(v, 0).fetch_empties]), [['board', true, true], ['fork', true, false], ['notes', true, false], ['box', false, false]]);
});

// The form of a service as its Settings opens it: `change` is what was typed into its fields, `stands`
// how the service stands, `remotes` the machines where they are not both online, `tied` its forwards
async function form_of(entry, change, stands, remotes, tied)
{
    const out = component_drive(await component_from_file('service_form.js', 'service_form'), {
        original: JSON.parse(JSON.stringify(entry)),
        names: [],
        remotes: (remotes === undefined) ? REMOTES : remotes,
        tied: (tied === undefined) ? [] : tied,
        stands: (stands === undefined) ? 'up' : stands,
    });
    Object.assign(out.draft, change);
    return out;
}
