const assert = require('assert');
const component_live = require('../modules/data_browser/tests/component_live');
const path = require('path');
const test = require('node:test');
const {createSSRApp, nextTick} = require('vue');
const {pathToFileURL} = require('url');
const {registerHooks} = require('node:module');
const {renderToString} = require('vue/server-renderer');

const PUBLIC = path.join(__dirname, '..', 'src', 'main', 'public');
const MB = 1024*1024;

// The page's own names for a module's files, as its import map has them
registerHooks({
    resolve: function (specifier, context, next) {
        const found = /^file_manager\/(.+)$/.exec(specifier);
        return next((found === null) ? specifier : pathToFileURL(path.join(__dirname, '..', 'modules', 'file_manager', 'ui', found[1])).href, context);
    },
});

// What serviceman says of a move of notes to vps1 with nothing in its way
const PLAN = {
    service: 'notes',
    from: 'laptop',
    to: 'vps1',
    folder: {from: '/home/user/notes', to: '/srv/notes', own: '/srv/notes', named: true, use: false, there: null},
    things: [{kind: 'folder', way: 'files', path: '/home/user/notes', to: '/srv/notes', bytes: 126*MB, there: null, bring: true}],
    stays: [],
    warns: [],
    stops: [],
    bytes: 126*MB,
};

// One machine to go to: it is picked and looked at as the page opens, and the button begins it
test('the page of a move looks at both machines, begins it and leads back', async function (t) {
    const {page, page_under, asks} = await page_live(t, {}, [answer_make(200, PLAN), answer_make(200, {going: {}})]);
    page_under.back_to(['move']);
    page.vm.open();
    assert.deepStrictEqual([page.vm.to, page.vm.looking, page.vm.can_move], ['vps1', true, false]);
    await settled();
    assert.deepStrictEqual([page.vm.looking, page.vm.can_move, page.vm.folder], [false, true, '/srv/notes']);
    assert.deepStrictEqual(page.vm.steps.map(v => [v.question, v.answer]), [['Where does it go?', 'vps1'], ['Which folder on vps1?', '/srv/notes'], ['What goes with it?', 'looked at']]);
    assert.deepStrictEqual(page.vm.rows.map(v => [v.title, v.from, v.to, v.size]), [['Its folder, with all that is in it', '/home/user/notes', '', '126MB']]);
    assert.deepStrictEqual(page.vm.lines.map(v => v.text), [
        'notes stops while its files go, and a visitor waits',
        '126MB goes to vps1, and its settings with it',
        'Its address stays: notes.example.com',
        'If it does not start on vps1, it goes back and is on laptop as before',
        'What it has on laptop stays there until you delete it',
    ]);
    await page.vm.click_move();
    assert.deepStrictEqual(asks, ['GET /api/v1/services/notes/move?to=vps1', 'POST /api/v1/services/notes/move {"to":"vps1","folder":"/srv/notes","use":[]}']);
    assert.deepStrictEqual([page_under.at, page.emitted], [[], [['begun']]]);
});

// The machine it is on and one that is away are there to be seen, and not to be picked
test('the machines a service cannot go to say why', async function (t) {
    const {page} = await page_live(t, {remotes: ['laptop', 'vps1', 'vps2'].map(v => remote_make(v)).concat([Object.assign(remote_make('desktop'), {phase: 'offline', left_at: 1000})])}, []);
    page.vm.open();
    assert.deepStrictEqual(page.vm.tiles.map(v => [v.value, v.why]), [['laptop', 'notes is there now'], ['vps1', ''], ['vps2', ''], ['desktop', 'desktop is offline']]);
    assert.deepStrictEqual([page.vm.to, page.vm.note], ['', 'Pick a machine first'], 'of two, a person picks');
});

// Another folder is asked about; the one that is there is used only once a person says so
test('what stands in the way holds the button until it is mended', async function (t) {
    const taken = Object.assign({}, PLAN, {
        folder: Object.assign({}, PLAN.folder, {there: 'other'}),
        things: [Object.assign({}, PLAN.things[0], {there: 'other'})],
        stops: ['/srv/notes is on vps1 already, and is not empty: pick another folder for it, or run it in the one there'],
        warns: ['report uses /home/user/notes/data too, and stays on laptop: each has a copy of its own from then on'],
        stays: ['its database shop stays in mysql-1 on laptop, and vps1 reaches it through a forward made with the move'],
    });
    const used = Object.assign({}, PLAN, {folder: Object.assign({}, PLAN.folder, {there: 'other', use: true}), things: [Object.assign({}, PLAN.things[0], {there: 'other', bring: false})], bytes: 0});
    const {page, asks} = await page_live(t, {}, [answer_make(200, taken), answer_make(200, used), answer_make(200, PLAN)]);
    page.vm.open();
    await settled();
    assert.deepStrictEqual([page.vm.can_move, page.vm.note, page.vm.steps.at(-1).answer], [false, 'One thing stands in the way', '']);
    assert.deepStrictEqual(page.vm.rows.map(v => v.kind), ['folder', 'stops', 'stays', 'warns']);
    assert.deepStrictEqual([page.vm.rows[0].use, page.vm.rows[0].use_label], ['/srv/notes', 'Use the folder that is there, as it is']);

    page.vm.use_change('/srv/notes');
    await settled();
    assert.deepStrictEqual([page.vm.can_move, page.vm.rows[0].size, page.vm.rows[0].note], [true, 'stays', 'The one on vps1 is used as it is, and nothing is copied into it.']);
    assert.strictEqual(page.vm.goes_said, 'Its settings go to vps1, and no files');

    page.vm.folder = '/srv/notes-2';
    page.vm.folder_look();
    await settled();
    assert.deepStrictEqual(asks, ['GET /api/v1/services/notes/move?to=vps1', 'GET /api/v1/services/notes/move?to=vps1&folder=%2Fsrv%2Fnotes&use=%2Fsrv%2Fnotes', 'GET /api/v1/services/notes/move?to=vps1&folder=%2Fsrv%2Fnotes-2']);
});

test('a machine that could not be looked at says why, and a move refused at the last moment too', async function (t) {
    const {page, page_under} = await page_live(t, {}, [answer_make(502, {error: 'vps1 did not answer within 15 s'}), answer_make(200, PLAN), answer_make(409, {error: 'port 8090 is taken on vps1, by nginx: give notes another port first, or stop that one'})]);
    page_under.back_to(['move']);
    page.vm.open();
    await settled();
    assert.deepStrictEqual([page.vm.trouble, page.vm.can_move], ['vps1 could not be looked at: vps1 did not answer within 15 s.', false]);
    page.vm.look();
    await settled();
    await page.vm.click_move();
    assert.deepStrictEqual([page.vm.error, page_under.at, page.emitted], ['Not moved: port 8090 is taken on vps1, by nginx: give notes another port first, or stop that one', ['move'], []]);
});

test('the address of a move that cannot be says why', async function (t) {
    const {page} = await page_live(t, {}, []);
    assert.strictEqual(page.vm.none_said, '');
    page.props.view = Object.assign({}, page.props.view, {move: {going: {from: 'laptop', to: 'vps1', step: 'copying', said: '', reason: ''}, ended: null, left: []}});
    await nextTick();
    assert.strictEqual(page.vm.none_said, 'notes is on its way to vps1: its page says how far it is.');
    page.props.view = Object.assign({}, page.props.view, {remotes: ['laptop', '#gpu']});
    await nextTick();
    assert.strictEqual(page.vm.none_said, 'notes runs on whichever of laptop, #gpu is there: that list is in its Settings, under What runs.');
});

// A move is its steps, the one under way with its time and what it waits for, and under it how far the copy is
test('the note of a move shows its steps and the one it is in', async function () {
    const said = (await import(path.join(PUBLIC, 'service_move_said.js'))).default;
    const layers = {title: 'Pulling demo/shop to vps1', unit: 'layer', files: null, files_done: 0, bytes: null, bytes_done: 0, ratio: 0};
    function note(more, copy) {
        return said(view_going(more, copy), [])[0];
    }
    function shown(more, copy) {
        return note(more, copy).steps.find(v => (v.state === 'now'));
    }
    function marks(more, copy) {
        return note(more, copy).steps.map(v => [{done: '+', now: '>', next: '-'}[v.state], v.text, v.said].join(' ').trim());
    }

    assert.deepStrictEqual([note({}).title, note({}).text], ['Moving to vps1', '']);
    assert.deepStrictEqual(marks({}), ['> Fetch the image 1m 5s', '- Stop on laptop', '- Copy the files', '- Set up on vps1', '- Start on vps1']);
    assert.deepStrictEqual(marks({step: 'copying', step_ms: 4000, said: 'vps1 cannot be reached; tried again in 17 s'}), ['+ Fetch the image', '+ Stop on laptop', '> Copy the files vps1 cannot be reached; tried again in 17 s · 4s', '- Set up on vps1', '- Start on vps1']);
    assert.deepStrictEqual(marks({steps: ['setting', 'starting'], step: 'starting', step_ms: null}), ['+ Set up on vps1', '> Start on vps1']);

    // An image: nothing is known of it before its first layer, and all of it is in before it is unpacked
    assert.strictEqual(shown({}, layers).copy, null);
    const half = Object.assign({}, layers, {files: 7, files_done: 3, ratio: 0.5});
    assert.strictEqual(shown({}, half).copy, half);
    assert.strictEqual(marks({}, Object.assign({}, half, {files_done: 7, ratio: 1}))[0], '> Fetch the image unpacking · 1m 5s');

    // What its setup and its start print there, the newest of it
    assert.deepStrictEqual([shown({}).lines, shown({step: 'setting'}).lines, shown({step: 'starting'}).lines], [[], ['two', 'three', 'four'], ['two', 'three', 'four']]);
});

// How far it is stands under the step it is of, before the steps to come
test('the progress of a move stands under the step on its way', async function () {
    const service_move_notes = (await import(path.join(PUBLIC, 'service_move_notes.js'))).default;
    const copy = {title: 'notes to vps1', unit: 'file', state: 'going', files: 4, files_done: 1, failed: 0, bytes: 4*MB, bytes_done: MB, ratio: null, samples: [], left_ms: 5000, now: null};
    async function shown(more) {
        const html = await renderToString(createSSRApp(service_move_notes, {view: view_going(more, copy), remotes: []}));
        return html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
    }

    assert.match(await shown({step: 'copying'}), /^Moving to vps1 ✓ Fetch the image ✓ Stop on laptop Copy the files 1m 5s notes to vps1 25% .*Time left about 5s .*· Set up on vps1 · Start on vps1 Cancel$/);
    assert.match(await shown({step: 'setting', stopped: true}), /Set up on vps1 1m 5s .*two three four · Start on vps1 Cancelling…$/);
});

test('the notes of a move say how it ended and what it left', async function () {
    const said = (await import(path.join(PUBLIC, 'service_move_said.js'))).default;
    const remotes = [{name: 'laptop', phase: 'online'}, {name: 'vps1', phase: 'offline'}];
    function words(move) {
        return said({name: 'notes', phase: 'running', copy: null, said: [], move: Object.assign({going: null, ended: null, left: []}, move)}, remotes).map(v => [v.kind, v.title, v.text]);
    }

    const back = {from: 'laptop', to: 'vps1', steps: [], step: 'back', step_ms: 2000, said: '', stopped: false, reason: 'vps1 has no room'};
    assert.deepStrictEqual(words({}), []);
    assert.deepStrictEqual(words({going: back}), [['back', 'Moving back to laptop', 'vps1 has no room · 2s']]);
    assert.deepStrictEqual(words({going: Object.assign({}, back, {reason: 'it was stopped by hand'})}), [['back', 'Moving back to laptop', '2s']]);

    const ended = {ok: true, from: 'laptop', to: 'vps1', at: 0, reason: '', lines: []};
    const left = [{machine: 'laptop', at: 0, bytes: 126*MB, paths: ['/srv/a', '/srv/b', '/srv/c', 'the volume shop_db'], error: ''}];
    assert.deepStrictEqual(words({ended}), [['moved', 'Moved to vps1', '']]);
    assert.deepStrictEqual(words({ended, left}), [['left', 'Moved to vps1', 'Its old files are still on laptop · 126MB']]);
    assert.deepStrictEqual(words({left}), [['left', 'Its old files are still on laptop · 126MB', '']]);
    const [note] = said({name: 'notes', phase: 'running', copy: null, said: [], move: {going: null, ended, left}}, remotes);
    assert.deepStrictEqual([note.can_delete, note.paths, note.paths_more], [true, ['/srv/a', '/srv/b', '/srv/c'], 1]);

    const failed = Object.assign({}, ended, {ok: false, reason: 'notes: its program ended (code 1) before anything answered', lines: ['no libfoo']});
    assert.deepStrictEqual(words({ended: failed}), [['failed', 'Not moved to vps1 · still on laptop', 'Its program ended (code 1) before anything answered']]);
    assert.deepStrictEqual(words({ended: Object.assign({}, failed, {reason: 'it was stopped by hand', lines: []})}), [['failed', 'Move to vps1 cancelled · still on laptop', '']]);
    assert.deepStrictEqual(words({ended: failed, left: [{machine: 'vps1', at: 0, bytes: 0, paths: ['/srv/notes'], error: 'vps1 is not connected'}]})[1], ['left', 'Its copied files are still on vps1', 'Not deleted: vps1 is not connected · vps1 is offline']);
});

// What a note's buttons ask of serviceman, a delete only after it was asked twice
test('the notes of a move stop it, close it, and delete what it left once that is asked', async function (t) {
    const service_move_notes = (await import(path.join(PUBLIC, 'service_move_notes.js'))).default;
    const asks = fetch_made(t, [answer_make(409, {error: 'report runs in /srv/a on laptop: move it, or remove it, before that is deleted'}), answer_make(200, {}), answer_make(200, {})]);
    const move = {going: null, ended: {ok: true, from: 'laptop', to: 'vps1', at: 0, reason: '', lines: []}, left: [{machine: 'laptop', at: 0, bytes: 0, paths: ['/srv/a'], error: ''}]};
    const page = component_live(service_move_notes, {view: {name: 'notes', phase: 'running', move, copy: null}, remotes: [{name: 'laptop', phase: 'online'}]});
    t.after(page.close);
    const [note] = page.vm.notes;
    assert.strictEqual(page.vm.is_asking(note), false);
    page.vm.click_ask(note);
    assert.deepStrictEqual([page.vm.is_asking(note), asks], [true, []], 'nothing is deleted yet');

    // Delete it comes to stand under the pointer: the second click of a double one is no yes
    await page.vm.click_delete(note, {detail: 2});
    assert.deepStrictEqual([page.vm.is_asking(note), asks], [true, []], 'nor by a double click');
    await page.vm.click_delete(note, {detail: 1});
    assert.deepStrictEqual([page.vm.error, page.vm.is_asking(note), page.emitted], ['Not done: report runs in /srv/a on laptop: move it, or remove it, before that is deleted', false, []]);
    await page.vm.click_keep(note);
    await page.vm.click_stop({kind: 'going', machine: ''});
    assert.deepStrictEqual(asks, ['POST /api/v1/services/notes/move/left {"machine":"laptop","delete":true}', 'POST /api/v1/services/notes/move/left {"machine":"laptop","delete":false}', 'DELETE /api/v1/services/notes/move']);
    assert.deepStrictEqual([page.vm.error, page.emitted], ['', [['changed'], ['changed']]]);
});

// The page alive on a laptop and vps1, serviceman answering its asks one after another with these
async function page_live(t, more, answers)
{
    const page_under = (await import(path.join(PUBLIC, 'page_under.js'))).default;
    const service_move_page = (await import(path.join(PUBLIC, 'service_move_page.js'))).default;
    const asks = fetch_made(t, answers);
    const view = {name: 'notes', type: 'shell', phase: 'running', remotes: ['laptop'], publish: {hosts: ['notes.example.com']}, move: {going: null, ended: null, left: []}};
    const state = {services: [view], remotes: more.remotes || ['laptop', 'vps1'].map(v => remote_make(v))};
    const out = {page: component_live(service_move_page, {view, state, machine: ''}), page_under, asks};
    t.after(function () {
        out.page.close();
        page_under.back_to([]);
    });
    return out;
}

// notes on its way to vps1, fetching its image there for a minute, as the status has it
//
//     more   what is other than that in its move
//     copy   what is on its way there, undefined for nothing
function view_going(more, copy)
{
    const going = {from: 'laptop', to: 'vps1', steps: ['images', 'stopping', 'copying', 'setting', 'starting'], step: 'images', step_ms: 65000, said: '', stopped: false, reason: ''};
    return {name: 'notes', phase: 'running', copy: copy || null, said: ['one', 'two', 'three', 'four'], move: {going: Object.assign(going, more), ended: null, left: []}};
}

function remote_make(name)
{
    return {name, title: name, phase: 'online', kind: 'server', machine: null, left_at: null};
}

function fetch_made(t, answers)
{
    const out = [];
    globalThis.fetch = async function (url, options) {
        out.push(`${options.method} ${url}${(options.body === undefined) ? '' : ` ${options.body}`}`);
        return answers.shift();
    };
    t.after(function () {
        delete globalThis.fetch;
    });
    return out;
}

function settled()
{
    return new Promise(function (resolve) {
        setTimeout(resolve, 5);
    });
}

function answer_make(status, body)
{
    return {ok: (status < 300), status, json: async () => body};
}
