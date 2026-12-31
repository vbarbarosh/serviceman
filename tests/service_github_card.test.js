const assert = require('assert');
const component_drive = require('./component_drive');
const component_from_file = require('./component_from_file');
const test = require('node:test');

const ADDRESS = 'https://github.com/you/notes';
const LAST = {commit: '2'.repeat(40), title: 'Time per round', at: '2020-01-02T10:00:00Z', folder: ''};

// The note is out of sight on a phone where Look again is pressed, and files alone have none
test('the card says in a few words how what runs stands with the last commit there', async function () {
    const says = [];
    for (const news of [null, {state: 'same'}, {state: 'newer', newer: 1}, {state: 'newer', newer: 12}, {state: 'newer', newer: null}, {state: 'apart', newer: 2}, {state: 'older'}, {state: 'absent'}, {state: 'unknown'}, {state: 'unknown', trouble: {said: 'GitHub could not be reached', token: false}}]) {
        const card = await card_of({news: (news === null) ? null : news_of(news)});
        says.push([card.says, card.can_look]);
    }
    assert.deepStrictEqual(says, [
        ['asking GitHub…', false],
        ['its last commit runs here: Time per round, committed on 2 Jan 2020', true],
        ['1 newer commit there', true],
        ['12 newer commits there', true],
        ['newer commits there', true],
        ['2 newer commits there', true],
        ['what runs here is ahead of it', true],
        ['what runs here is not there', true],
        ['which commit runs here is not known', true],
        ['GitHub could not be reached', true],
    ]);
    const looking = await card_of({news: news_of({state: 'same'}), looking: true});
    assert.deepStrictEqual([looking.says, looking.can_look], ['asking GitHub…', false]);
    const none = await card_of({view: {name: 'notes', type: 'shell', github: null}});
    assert.deepStrictEqual([none.says, none.can_look], ['its new versions can come from one, each once you press Update', false]);
    const files = await card_of({view: {name: 'notes', type: 'files', github: null}});
    assert.strictEqual(files.says, 'its new versions can come from one, each once you press Update from GitHub', 'the button in the head of files');
});

test('a repository is connected with its address and, for a private one, a token', async function (t) {
    const asked = asked_mocked(t, [404, {error: 'GitHub has no public repository you/notes: a private one needs a token'}], [400, {error: 'the token has a space in it'}], [409, {error: 'you/notes is empty: it has no commit yet'}], [200, {}]);
    const card = await card_of({view: {name: 'notes', github: null}, editing: 'github'});
    assert.deepStrictEqual([card.address, card.is_wrong, card.can_save, card.focused], ['', false, false, ['address']]);
    card.address = 'https://gitlab.com/you/notes';
    assert.deepStrictEqual([card.is_wrong, card.can_save], [true, false]);
    await card.submit();
    assert.deepStrictEqual(asked, [], 'what is no address of GitHub\'s is not sent');

    // Refused, it is all there to be corrected, and said as a sentence
    card.address = 'you/notes';
    await card.submit();
    assert.deepStrictEqual([card.trouble, card.busy, card.address, card.emitted], ['GitHub has no public repository you/notes: a private one needs a token', '', 'you/notes', []]);
    card.token = 'two words';
    await card.submit();
    assert.strictEqual(card.trouble, 'The token has a space in it');
    await card.submit();
    assert.strictEqual(card.trouble, 'you/notes is empty: it has no commit yet', 'a name stays as it is written');
    card.token = 'github_pat_1';
    const going = card.submit();
    await card.submit();
    await going;
    assert.deepStrictEqual(asked, [
        ['PUT', '/api/v1/services/notes/github', `{"address":"${ADDRESS}","token":""}`],
        ['PUT', '/api/v1/services/notes/github', `{"address":"${ADDRESS}","token":"two words"}`],
        ['PUT', '/api/v1/services/notes/github', `{"address":"${ADDRESS}","token":"two words"}`],
        ['PUT', '/api/v1/services/notes/github', `{"address":"${ADDRESS}","token":"github_pat_1"}`],
    ], 'sent once, whoever presses twice');
    assert.deepStrictEqual([card.trouble, card.emitted], ['', [['edit', ''], ['saved', '']]]);
});

test('the card of one connected opens with its address, and is saved once something in it is changed', async function (t) {
    const asked = asked_mocked(t, [200, {}], [200, {}]);
    const card = await card_of({news: news_of({state: 'same'}), editing: 'github'});
    assert.deepStrictEqual([card.address, card.token, card.can_save, card.token_says], [ADDRESS, '', false, 'kept in Secrets']);
    card.address = 'https://github.com/you/other';
    assert.deepStrictEqual([card.can_save, card.token_says], [true, 'github_pat_…'], 'another repository has a token of its own');
    await card.submit();
    assert.deepStrictEqual(card.emitted, [['edit', ''], ['saved', '']], 'the page asks of another one by itself');

    // The same one with another token: nothing on the page changes that would have GitHub asked
    const renewed = await card_of({news: news_of({state: 'unknown', trouble: {said: 'expired', token: true}}), editing: 'github'});
    assert.deepStrictEqual([renewed.token_says, renewed.focused], ['github_pat_…', ['token']], 'one that GitHub does not take is asked for anew');
    renewed.token = 'github_pat_2';
    await renewed.submit();
    assert.deepStrictEqual(asked[1], ['PUT', '/api/v1/services/notes/github', `{"address":"${ADDRESS}","token":"github_pat_2"}`]);
    assert.deepStrictEqual(renewed.emitted, [['edit', ''], ['saved', ''], ['look']]);
});

test('a repository is let go at once, and connected again with its address there', async function (t) {
    const asked = asked_mocked(t, [500, {error: 'the disk is full'}], [200, {}]);
    const card = await card_of({news: news_of({state: 'same'}), editing: 'github'});
    assert.strictEqual(card.foot, 'Its new versions come from there, each once you press Update. Disconnect leaves the token in Secrets.');
    await card.click_disconnect();
    assert.deepStrictEqual([card.trouble, card.emitted], ['The disk is full', []]);
    await card.click_disconnect();
    assert.deepStrictEqual(asked, [['DELETE', '/api/v1/services/notes/github', undefined], ['DELETE', '/api/v1/services/notes/github', undefined]]);
    assert.deepStrictEqual(card.emitted, [['edit', ''], ['saved', ADDRESS]]);
    const again = await card_of({view: {name: 'notes', github: null}, editing: 'github', before: ADDRESS});
    assert.deepStrictEqual([again.address, again.can_save], [ADDRESS, true]);
    for (const props of [{view: {name: 'notes', github: null}, news: news_of({})}, {news: news_of({has_token: false})}, {}]) {
        const card = await card_of(props);
        assert.strictEqual(card.foot, 'Its new versions come from there, each once you press Update.', 'no token of its is known');
    }
});

test('while another card is open its button waits, and what was typed and cancelled is gone', async function () {
    const {template} = await component_from_file('service_github_card.js', 'service_github_card');
    assert.match(template, /<button v-if="\(is_open === false\)" type="button" :disabled="\(editing !== ''\)"/);
    const card = await card_of({editing: 'runs'});
    assert.strictEqual(card.is_open, false);
    card.address = 'https://github.com/you/other';
    card.token = 'github_pat_1';
    card.trouble = 'GitHub has no public repository you/other';
    await opened(card, 'github');
    assert.deepStrictEqual([card.is_open, card.address, card.token, card.trouble], [true, ADDRESS, '', '']);
});

test('the page is told that something is typed in it, as long as it is open', async function () {
    const {watch} = await component_from_file('service_github_card.js', 'service_github_card');
    const card = await card_of({editing: 'github'});
    assert.strictEqual(card.is_typed, false);
    card.token = 'github_pat_1';
    watch.is_typed.call(card, card.is_typed);
    card.token = '';
    card.address = '';
    watch.is_typed.call(card, card.is_typed);
    assert.deepStrictEqual(card.emitted, [['edit', 'github', true], ['edit', 'github', true]]);
    card.editing = '';
    watch.is_typed.call(card, false);
    assert.strictEqual(card.emitted.length, 2, 'closed, it says nothing: another may be open');
});

// The card of a service as its Settings give it; focused: the fields that were given the keyboard
async function card_of(props)
{
    const card = component_drive(await component_from_file('service_github_card.js', 'service_github_card'), Object.assign({view: {name: 'notes', type: 'shell', github: ADDRESS}}, props));
    card.focused = [];
    card.$refs = {address: {focus: () => card.focused.push('address')}, token: {focus: () => card.focused.push('token')}};
    card.$nextTick = function (then) {
        then();
    };
    await opened(card, card.editing);
    return card;
}

async function opened(card, editing)
{
    const {watch} = await component_from_file('service_github_card.js', 'service_github_card');
    card.editing = editing;
    watch.is_open.handler.call(card, card.is_open);
}

function news_of(changes)
{
    return Object.assign({address: ADDRESS, repository: 'you/notes', has_token: true, running: '1'.repeat(40), last: LAST, state: 'same', newer: null, trouble: null, failed: null}, changes);
}

// What serviceman is asked, [method, address, body], and its answers in turn, [status, body]
function asked_mocked(t, ...answers)
{
    const out = [];
    t.mock.method(globalThis, 'fetch', async function (url, options) {
        out.push([options.method, url, options.body]);
        const [status, body] = answers.shift();
        return Response.json(body, {status});
    });
    return out;
}
