const assert = require('assert');
const component_live = require('../modules/data_browser/tests/component_live');
const path = require('path');
const test = require('node:test');
const {nextTick} = require('vue');

const PUBLIC = path.join(__dirname, '..', 'src', 'main', 'public');

// What a machine with a bit of everything on it answers
const FACTS = {
    remote: 'vps1',
    refused: null,
    serviceman_here: false,
    containers: {back: ['db'], serviceman: ['shop', 'thumbs'], maybe: ['worker'], stay: ['a', 'b', 'c', 'd', 'e']},
    terminals: 1,
    last: {at: 1000000, down_ms: 63000},
    errors: {containers: null, terminals: null, last: null},
};

// /health/restart/vps1: the page reads the machine as it opens, says what a restart ends, and
// Restart now asks for it and leads back to the list it was asked from
test('the page of a restart says what it ends, asks for it and leads back', async function (t) {
    const {page, page_under, asks} = await page_live(t, [answer_make(200, FACTS), answer_make(200, {remote: 'vps1'})]);
    page_under.back_to(['restart', 'vps1']);
    page.vm.load();
    await settled();
    assert.strictEqual(page.vm.title, 'Restart vps1');
    assert.match(page.vm.away_text, /^about 1m 3s: its last restart, /);
    assert.strictEqual(page.vm.back_text, 'its agent, as systemd starts it · db (1 container), by their restart policy · shop and thumbs (2 containers), as serviceman starts its services');
    assert.deepStrictEqual(page.vm.ends, [
        {text: 'a, b, c and 2 more (5 containers), with no restart policy', tone: 'bad'},
        {text: 'worker (1 container), on-failure: back only if it ended with an error', tone: 'warn'},
        {text: '1 kept terminal', tone: 'bad'},
        {text: 'whatever else runs there that nothing starts at boot', tone: ''},
    ]);
    await page.vm.click_restart_now();
    assert.deepStrictEqual(asks, ['GET /api/v1/remotes/vps1/restart', 'POST /api/v1/remotes/vps1/restart']);
    assert.deepStrictEqual([page_under.at, page_under.replaces], [[], true], 'Back does not come in again');
});

test('a restart refused says why, and Look again asks anew', async function (t) {
    const {page, page_under} = await page_live(t, [
        answer_make(409, {error: 'vps1 is not connected'}),
        answer_make(200, FACTS),
        answer_make(409, {error: 'vps2 is restarting: one machine at a time, this one once it is back'}),
        answer_make(200, Object.assign({}, FACTS, {refused: 'vps1 has no root agent'})),
    ]);
    page_under.back_to(['restart', 'vps1']);
    page.vm.load();
    await settled();
    assert.deepStrictEqual([page.vm.facts, page.vm.refused], [null, 'vps1 is not connected']);
    page.vm.click_look_again();
    await settled();
    assert.deepStrictEqual([page.vm.facts, page.vm.refused], [FACTS, null]);
    await page.vm.click_restart_now();
    assert.deepStrictEqual([page.vm.refused, page.vm.asking, page_under.at], ['vps2 is restarting: one machine at a time, this one once it is back', false, ['restart', 'vps1']]);
    page.vm.click_look_again();
    await settled();
    assert.strictEqual(page.vm.refused, 'vps1 has no root agent');
});

// Asked, and the page left before the answer came: the page gone to stays
test('an ask answered after its page was left leads nowhere', async function (t) {
    let answer;
    const {page, page_under} = await page_live(t, [new Promise(function (resolve) {
        answer = resolve;
    })]);
    page_under.back_to(['restart', 'vps1']);
    const asked = page.vm.click_restart_now();
    page_under.back_to(['machines', 'vps1']);
    answer(answer_make(200, {remote: 'vps1'}));
    await asked;
    assert.deepStrictEqual(page_under.at, ['machines', 'vps1']);
});

test('with nothing there that wants a restart, its address says so', async function (t) {
    const {page, page_under} = await page_live(t, []);
    page.props.why = null;
    page_under.back_to(['restart', 'vps1']);
    await nextTick();
    assert.strictEqual(page.vm.none_said, 'vps1 wants no restart now.');
    page.props.why = 'an installed update wants the machine restarted';
    await nextTick();
    assert.strictEqual(page.vm.none_said, '');
});

test('a machine wants a restart where an update installed on it says so', async function () {
    const restart_why = (await import(path.join(PUBLIC, 'restart_why.js'))).default;
    assert.strictEqual(restart_why({machine: {updates: {pending: 0, reboot: true}}}), 'an installed update wants the machine restarted');
    for (const remote of [undefined, {}, {machine: null}, {machine: {}}, {machine: {updates: null}}, {machine: {updates: {pending: 3, reboot: false}}}]) {
        assert.strictEqual(restart_why(remote), null);
    }
});

// The page alive, serviceman answering its asks one after another with these
async function page_live(t, answers)
{
    const page_under = (await import(path.join(PUBLIC, 'page_under.js'))).default;
    const restart_page = (await import(path.join(PUBLIC, 'restart_page.js'))).default;
    const asks = [];
    globalThis.fetch = async function (url, options) {
        asks.push(`${options.method || 'GET'} ${url}`);
        return answers.shift();
    };
    const page = component_live(restart_page, {at: ['restart', 'vps1'], remote: 'vps1', why: 'a kernel waits', now: 2000000});
    t.after(function () {
        page.close();
        page_under.back_to([]);
        delete globalThis.fetch;
    });
    return {page, page_under, asks};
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
