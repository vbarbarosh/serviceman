const assert = require('assert');
const component_live = require('../modules/data_browser/tests/component_live');
const fs = require('fs');
const path = require('path');
const test = require('node:test');
const {nextTick} = require('vue');

const PUBLIC = path.join(__dirname, '..', 'src', 'main', 'public');

// Each change is on the page before its answer; those made while one is being saved go with the
// next write, the newest alone
test('Boards: quick changes are shown at once and saved together', async function (t) {
    const pane = await pane_of(t);
    pane.vm.board_change('home', 'apps', ['mail']);
    pane.vm.board_change('home', 'apps', ['mail', 'notes']);
    pane.vm.board_change('home', 'apps', ['notes', 'mail']);
    assert.deepStrictEqual(pane.apps(), ['notes', 'mail']);
    assert.deepStrictEqual([pane.vm.said.text, pane.vm.busy, pane.puts.length], ['Saving…', true, 1]);
    await pane.answer(200, {ok: true});
    assert.deepStrictEqual([pane.vm.said.text, pane.vm.busy], ['Saving…', true], 'the newest is still to be saved');
    await pane.answer(200, {ok: true});
    assert.deepStrictEqual(pane.puts.map(v => v.boards[0].apps), [['mail'], ['notes', 'mail']], 'the one between was never written');
    assert.deepStrictEqual([pane.vm.said.text, pane.vm.said.part, pane.vm.busy, pane.apps()], ['Saved', 'apps', false, ['notes', 'mail']]);
});

// Whatever the page showed meanwhile, it ends on the last list serviceman took
test('Boards: a refusal takes the page back to what serviceman has, and says why where it was asked', async function (t) {
    const pane = await pane_of(t);
    pane.vm.board_change('home', 'apps', ['mail']);
    pane.vm.board_change('home', 'machines', ['vps1']);
    await pane.answer(200, {ok: true});
    await pane.answer(400, {error: 'no remote named vps1'});
    assert.deepStrictEqual([pane.apps(), pane.vm.boards[0].machines], [['mail'], []]);
    assert.deepStrictEqual(pane.vm.said, {text: 'Not saved', tone: 'bad', why: 'no remote named vps1', board: 'home', part: 'machines'});
    pane.vm.board_change('home', 'apps', []);
    await pane.answer(null);
    assert.deepStrictEqual([pane.apps(), pane.vm.said.why, pane.vm.busy], [['mail'], 'the answer never came back', false]);
});

// Its page opens before serviceman has it, and takes apps at once: refused, there is no board
// left whose page could say so
test('Boards: a new board refused with an app on it already is said on the list', async function (t) {
    const pane = await pane_of(t);
    pane.vm.save(pane.vm.boards.concat([{name: 'apps', machines: [], apps: [], port: 3000}]), null, 'apps made');
    pane.vm.board_change('apps', 'apps', ['mail']);
    await pane.answer(400, {error: 'the disk is full'});
    assert.deepStrictEqual(pane.vm.boards.map(v => v.name), ['home']);
    assert.deepStrictEqual([pane.vm.note, pane.vm.bad, pane.vm.said], ['Not saved: the disk is full', true, null]);
});

// The page asks how everything is each second: an answer that set out before a save ended says
// the old list, and would take the change back for that second
test('Boards: news from before the last save is passed over, and later news is taken', async function (t) {
    const pane = await pane_of(t);
    const before = performance.now();
    pane.vm.board_change('home', 'apps', ['mail']);
    await pane.news([], performance.now());
    assert.deepStrictEqual(pane.apps(), ['mail'], 'while it is being saved');
    await pane.answer(200, {ok: true});
    await pane.news([], before);
    assert.deepStrictEqual(pane.apps(), ['mail'], 'asked for before it was saved');
    await pane.news(['notes'], performance.now());
    assert.deepStrictEqual(pane.apps(), ['notes'], 'changed elsewhere since');
    assert.match(fs.readFileSync(path.join(PUBLIC, 'serviceman.js'), 'utf8'), /this\.state = Object\.assign\(loaded, \{asked_at\}\);/, 'the page says when it asked');
});

test('Boards: an app dropped on a board\'s row goes last on it, and one it has stays where it is', async function (t) {
    const pane = await pane_of(t, ['mail', 'notes']);
    pane.vm.app_put('site', pane.vm.boards[0]);
    await pane.answer(200, {ok: true});
    assert.deepStrictEqual([pane.apps(), pane.vm.note, pane.vm.bad], [['mail', 'notes', 'site'], 'site is on home', false]);
    pane.vm.app_put('mail', pane.vm.boards[0]);
    assert.deepStrictEqual([pane.apps(), pane.vm.note, pane.puts.length], [['mail', 'notes', 'site'], 'mail is on home already', 1]);
});

// The Boards page over one board, home, with `apps` on it. Each write waits for `answer`: a
// status and a body, or null for one that never comes; `news` is what the page's next look at
// serviceman brings, asked for at `asked_at`
async function pane_of(t, apps)
{
    const boards_pane = (await import(path.join(PUBLIC, 'boards_pane.js'))).default;
    const puts = [];
    const waits = [];
    const fetch_before = globalThis.fetch;
    globalThis.fetch = function (url, options) {
        puts.push(JSON.parse(options.body));
        return new Promise(function (resolve, reject) {
            waits.push({resolve, reject});
        });
    };
    function state_of(apps, asked_at) {
        return {asked_at, boards: [{name: 'home', machines: [], apps, port: 3000}], remotes: [], services: ['mail', 'notes', 'site'].map(v => ({name: v, title: ''}))};
    }
    const pane = component_live(boards_pane, {state: state_of(apps || [], performance.now())});
    t.after(function () {
        globalThis.fetch = fetch_before;
        pane.close();
    });
    return {
        vm: pane.vm,
        puts,
        apps: () => Array.from(pane.vm.boards[0].apps),
        answer: async function (status, body) {
            const {resolve, reject} = waits.shift();
            if (status === null) {
                reject(new TypeError('Failed to fetch'));
            }
            else {
                resolve({ok: (status === 200), status, json: async () => body});
            }
            await settled();
        },
        news: async function (apps, asked_at) {
            pane.props.state = state_of(apps, asked_at);
            await settled();
        },
    };
}

// Until what waits on an answer has gone on, the next write sent
async function settled()
{
    await new Promise(function (resolve) {
        setImmediate(resolve);
    });
    await nextTick();
}
