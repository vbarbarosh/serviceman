const assert = require('assert');
const component_drive = require('./component_drive');
const fs = require('fs');
const path = require('path');
const test = require('node:test');

const PUBLIC = path.join(__dirname, '..', 'src', 'main', 'public');
const KIND = {key: 'pid', find: 'a process', search: ['command'], tree: {id: 'pid', parent: 'ppid', open: 1}, sort: {key: 'cpu', down: true}, columns: [{key: 'command', label: 'Command'}, {key: 'cpu', label: 'CPU', sort: true}]};

// A list read again every five seconds, as the processes are, on a machine that gives `answers` in
// turn, the last of them from then on; `takes` is how long an answer is on its way, `points` puts
// the pointer over its rows or its tools, `hides` hides the browser tab or shows it
async function list_open(t, answers, props)
{
    const {default: items_view} = await import(path.join(PUBLIC, 'items_view.js'));
    const {default: read_repeat} = await import(path.join(PUBLIC, 'read_repeat.js'));
    const before = {document: globalThis.document, fetch: globalThis.fetch};
    const heard = new Set();
    const rig = {asked: 0, takes: 0, focused: null, heard};
    t.after(function () {
        Object.assign(globalThis, before);
    });
    t.mock.timers.enable({apis: ['setTimeout', 'Date']});
    globalThis.document = {
        hidden: false,
        addEventListener: function (name, handler) {
            heard.add(handler);
        },
        removeEventListener: function (name, handler) {
            heard.delete(handler);
        },
    };
    globalThis.fetch = async function () {
        rig.asked++;
        if (rig.takes > 0) {
            await new Promise(v => setTimeout(v, rig.takes));
        }
        const items = (answers.length > 1) ? answers.shift() : answers[0];
        return {ok: true, json: async () => ({items: items.map(v => ({pid: v[0], ppid: v[1], cpu: v[2], command: `run ${v[0]}`}))})};
    };
    const list = component_drive(items_view, Object.assign({module: 'processes', live: true}, props));
    Object.assign(list, {kind_now: KIND, $slots: {}, $el: {querySelector: v => ((v === 'tbody :focus-visible') ? rig.focused : undefined)}});
    Object.assign(rig, {
        keys: function () {
            return list.rows.map(v => Number(v.key));
        },
        points: function (part) {
            list.pointer_over({target: {closest: v => ((v === part) ? {} : null)}});
        },
        hides: async function (hidden) {
            globalThis.document.hidden = hidden;
            for (const handler of heard) {
                handler();
            }
            await settled();
        },
        passes: async function (ms) {
            t.mock.timers.tick(ms);
            await settled();
        },
    });
    await list.read();
    rig.leave = read_repeat(5000, list.read_again);
    return {list, rig};
}

// Every answer that is there has been taken
async function settled()
{
    for (let i = 0; i < 20; i++) {
        await Promise.resolve();
    }
}

// The numbers over the list of processes moved every two seconds, and the list stood still
test('a list is read again by itself, and its tools say nothing of it meanwhile', async function (t) {
    const {list, rig} = await list_open(t, [[[1, 0, 10]], [[1, 0, 20]], [[1, 0, 30]]]);
    const said = list.note;
    assert.match(said, /^Updated /);
    rig.takes = 300;
    await rig.passes(4999);
    assert.strictEqual(rig.asked, 1);
    await rig.passes(1);
    assert.deepStrictEqual([rig.asked, list.busy, list.note], [2, false, said], 'on its way, and nothing turns');
    await rig.passes(300);
    assert.strictEqual(list.rows[0].item.cpu, 20);
    await rig.passes(5000);
    await rig.passes(300);
    assert.strictEqual(list.rows[0].item.cpu, 30);

    rig.takes = 300;
    await rig.passes(5000);
    rig.leave();
    await rig.passes(60000);
    assert.deepStrictEqual([rig.asked, rig.heard.size], [4, 0], 'a page that is left reads no more, once the last is in');
});

// Refresh pressed while the list reads by itself
test('a read asked for by hand is said, whatever is on its way', async function (t) {
    const {list, rig} = await list_open(t, [[[1, 0, 10]]]);
    rig.takes = 300;
    await rig.passes(5000);
    const asked = list.read();
    assert.deepStrictEqual([list.busy, list.note, rig.asked], [true, 'Loading…', 3]);
    await rig.passes(300);
    await asked;
    assert.strictEqual(list.busy, false);
    assert.match(list.note, /^Updated /);
});

// A slow machine, or a phone far from its mast: the list takes a tenth of its time, not all of it
test('a list that takes long to come is read again nine times as long after', async function (t) {
    const {rig} = await list_open(t, [[[1, 0, 10]]]);
    rig.takes = 2000;
    await rig.passes(5000);
    await rig.passes(2000);
    await rig.passes(17999);
    assert.strictEqual(rig.asked, 2);
    await rig.passes(1);
    assert.strictEqual(rig.asked, 3);
});

test('nothing is read for a browser tab out of sight, nor from a machine that is away', async function (t) {
    const {list, rig} = await list_open(t, [[[1, 0, 10]]]);
    await rig.hides(true);
    await rig.passes(60000);
    assert.strictEqual(rig.asked, 1);
    await rig.hides(false);
    assert.strictEqual(rig.asked, 2, 'shown again, it is read at once');
    list.offline = true;
    await rig.passes(60000);
    assert.strictEqual(rig.asked, 2);
    list.offline = false;
    await rig.passes(5000);
    assert.strictEqual(rig.asked, 3);
});

// Sorted by its CPU, most of the list has another order at every read: a row is not to go from
// under the hand that points at it
test('the rows under the pointer stay where they are while the numbers in them go on', async function (t) {
    const {list, rig} = await list_open(t, [
        [[1, 0, 9], [2, 1, 50], [3, 1, 40]],
        [[1, 0, 9], [3, 1, 60], [4, 1, 99]],
        [[1, 0, 9], [3, 1, 70], [4, 1, 98]],
    ]);
    list.sort = KIND.sort;
    assert.deepStrictEqual(rig.keys(), [2, 3, 1]);
    rig.points('tbody');
    await rig.passes(5000);
    assert.deepStrictEqual(rig.keys(), [2, 3, 1]);
    assert.deepStrictEqual(list.rows.map(v => [v.item.cpu, v.dim]), [[50, true], [60, false], [9, false]], 'the one that ended keeps its last word, dimmed');
    assert.strictEqual(list.rows_stand, true);
    assert.deepStrictEqual(list.all.map(v => v.pid), [1, 3, 4], 'what the footer counts is the list as it is');

    // Another order asked for is given at once, the pointer still there
    list.sort_by('command');
    assert.deepStrictEqual([rig.keys(), list.rows_stand], [[1, 3, 4], false]);
    list.sort_by('cpu');
    rig.points('thead');
    await rig.passes(5000);
    assert.deepStrictEqual([rig.keys(), list.rows_stand], [[4, 3, 1], false]);

    // The keyboard is a hand too
    rig.focused = {};
    await rig.passes(5000);
    assert.strictEqual(list.rows_stand, true);
});

// A process ended while its page was read: its command and its last numbers went with it
test('the page of one that leaves the list stays, and says that it is gone', async function (t) {
    const {default: page_under} = await import(path.join(PUBLIC, 'page_under.js'));
    t.after(() => page_under.back_to([]));
    const {list, rig} = await list_open(t, [[[1, 0, 9], [2, 1, 50]], [[1, 0, 9], [2, 1, 60]], [[1, 0, 9]]], {gone: 'It has ended.'});
    page_under.back_to(['2']);
    await rig.passes(5000);
    assert.deepStrictEqual([list.rows_all.map(v => [v.key, v.item.cpu]), list.note_said], [[['1', 9], ['2', 60]], '']);
    await rig.passes(5000);
    await rig.passes(5000);
    assert.deepStrictEqual([list.rows_all.map(v => [v.key, v.item.cpu]), list.note_said], [[['1', 9], ['2', 60]], 'It has ended.']);
    assert.deepStrictEqual(rig.keys(), [1], 'the list itself is as the machine has it');

    page_under.back_to(['1']);
    assert.strictEqual(list.note_said, '');
    page_under.back_to([]);
    await rig.passes(5000);
    page_under.back_to(['2']);
    assert.deepStrictEqual(list.rows_all.map(v => v.key), ['1'], 'opened now, it is not there');
});

test('a branch that comes later starts folded, and one opened by hand stays open', async function (t) {
    const {list, rig} = await list_open(t, [
        [[1, 0, 0], [2, 1, 0], [21, 2, 0], [3, 1, 0]],
        [[1, 0, 0], [2, 1, 0], [21, 2, 0], [22, 2, 0], [3, 1, 0], [31, 3, 0]],
        [[1, 0, 0], [2, 1, 0], [3, 1, 0]],
        [[1, 0, 0], [2, 1, 0], [23, 2, 0], [3, 1, 0], [31, 3, 0], [4, 1, 0], [41, 4, 0]],
    ]);
    assert.deepStrictEqual(rig.keys(), [1, 2, 3]);
    list.branch_toggle(list.rows[1]);
    assert.deepStrictEqual(rig.keys(), [1, 2, 21, 3]);
    await rig.passes(5000);
    assert.deepStrictEqual(rig.keys(), [1, 2, 21, 22, 3], 'cron started a job, and its row says +1');
    assert.strictEqual(list.rows[4].hidden, 1);
    await rig.passes(5000);
    assert.deepStrictEqual(rig.keys(), [1, 2, 3]);
    list.fold_all();
    assert.deepStrictEqual(rig.keys(), [1]);
    list.fold_all();
    await rig.passes(5000);
    assert.deepStrictEqual(rig.keys(), [1, 2, 23, 3, 31, 4], 'all that was there is unfolded still, the one that is new is not');
});

// The words came on a line of their own, and the rows went down from under the pointer
test('the words that the rows are held take no room as they come', function () {
    assert.match(fs.readFileSync(path.join(PUBLIC, 'items_view.js'), 'utf8'), /<span v-if="live" class="muted rows-still" :class="\{on: rows_stand\}"/);
    const css = fs.readFileSync(path.join(PUBLIC, 'serviceman.css'), 'utf8');
    assert.match(css, /\n\.list-right > \.rows-still \{\n {4}visibility: hidden;\n\}\n\n\.list-right > \.rows-still\.on \{\n {4}visibility: visible;\n\}\n/);
    assert.match(css, /\n@media \(max-width: 600px\) \{\n(?: {4}\/\*[^*]*\*\/\n)? {4}\.list-right > \.rows-still \{\n {8}display: none;\n {4}\}\n/);
});

test('the processes of a machine are read again while they are looked at', async function () {
    const text = fs.readFileSync(path.join(__dirname, '..', 'modules', 'processes', 'ui', 'processes.js'), 'utf8');
    assert.match(text, /\nconst READ_EVERY_MS = 5000;\n/);
    assert.match(text, /<items-view ref="list" live /);
    assert.match(text, /mounted: function \(\) \{\n {8}this\.repeat_stop = read_repeat\(READ_EVERY_MS, \(\) => this\.\$refs\.list\.read_again\(\)\);\n/);
    assert.match(text, /beforeUnmount: function \(\) \{\n {8}this\.repeat_stop\(\);\n/);
});
