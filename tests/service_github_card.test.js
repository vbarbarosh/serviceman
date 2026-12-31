const assert = require('assert');
const component_drive = require('./component_drive');
const component_from_file = require('./component_from_file');
const test = require('node:test');
const {createSSRApp} = require('vue');
const {renderToString} = require('vue/server-renderer');

const ADDRESS = 'https://github.com/you/notes';
const LAST = {commit: '2'.repeat(40), title: 'Time per round', at: '2020-01-02T10:00:00Z', folder: ''};

// The note is out of sight on a phone where Look again is pressed, and files alone have none
test('the card says in a few words how what runs stands with the last commit there', async function () {
    const says = [];
    for (const news of [null, {state: 'same'}, {state: 'newer', newer: 1}, {state: 'newer', newer: 12}, {state: 'newer', newer: null}, {state: 'apart', newer: 2}, {state: 'older'}, {state: 'absent'}, {state: 'unknown'}]) {
        const card = await card_of({news: (news === null) ? null : news_of(news)});
        says.push([card.says, card.can_look, card.is_said_above]);
    }
    assert.deepStrictEqual(says, [
        ['asking GitHub…', false, false],
        ['the last commit there: Time per round, committed on 2 Jan 2020', true, false],
        ['1 newer commit there', true, false],
        ['12 newer commits there', true, false],
        ['newer commits there', true, false],
        ['2 newer commits there', true, false],
        ['what runs here is ahead of it', true, false],
        ['what runs here is not there', true, false],
        ['which commit runs here is not known', true, false],
    ]);
    const looking = await card_of({news: news_of({state: 'same'}), looking: true});
    assert.deepStrictEqual([looking.says, looking.can_look], ['asking GitHub…', false]);
    const none = await card_of({view: {name: 'notes', type: 'shell', github: null}});
    assert.deepStrictEqual([none.is_open, none.can_look], [false, false], 'one line, and Connect');
});

// The words were there twice, a hand apart
test('why GitHub does not say it is told in the note under the head, and in the card of files alone, which have none', async function () {
    const news = news_of({state: 'unknown', trouble: {said: 'GitHub could not be reached', token: false}});
    const program = await card_of({news});
    assert.strictEqual(program.is_said_above, true);
    const files = await card_of({view: {name: 'notes', type: 'files', github: ADDRESS}, news});
    assert.deepStrictEqual([files.is_said_above, files.says], [false, 'GitHub could not be reached']);
});

test('a repository is connected with its address and, for a private one, a token', async function (t) {
    const asked = asked_mocked(t, [404, {error: 'GitHub has no public repository you/notes: a private one needs a token'}], [400, {error: 'the token has a space in it'}], [409, {error: 'you/notes is empty: it has no commit yet'}], [200, {}]);
    const card = await card_of({view: {name: 'notes', github: null}});
    card.open();
    assert.deepStrictEqual([card.is_open, card.address, card.change, card.focused], [true, '', null, ['address']]);

    // Half of it typed is said to be wrong once Save was pressed, and not letter by letter
    card.address = 'https://gitlab.com/you/notes';
    assert.deepStrictEqual([card.problem, card.trouble], ['An address on GitHub, like https://github.com/you/notes', '']);
    card.tried = true;
    assert.strictEqual(card.trouble, card.problem);
    Object.assign(card, {address: '', token: 'github_pat_1'});
    assert.deepStrictEqual([card.trouble, card.change.changes], ['Which repository is the token for?', ['token for GitHub changed']]);

    // Refused, it is all there to be corrected, and said as a sentence
    Object.assign(card, {address: 'you/notes', token: ''});
    assert.deepStrictEqual([card.trouble, card.change.changes], ['', ['repository none → you/notes']]);
    assert.strictEqual(await card.change.save('notes'), 'GitHub has no public repository you/notes: a private one needs a token');
    assert.deepStrictEqual([card.address, card.emitted], ['you/notes', []]);
    card.token = 'two words';
    assert.strictEqual(await card.change.save('notes'), 'The token has a space in it');
    assert.strictEqual(await card.change.save('notes'), 'you/notes is empty: it has no commit yet', 'a name stays as it is written');
    card.token = 'github_pat_1';
    assert.strictEqual(await card.change.save('notes-2'), '', 'under the name it was given in the same Save');
    assert.deepStrictEqual(asked, [
        ['PUT', '/api/v1/services/notes/github', `{"address":"${ADDRESS}","token":""}`],
        ['PUT', '/api/v1/services/notes/github', `{"address":"${ADDRESS}","token":"two words"}`],
        ['PUT', '/api/v1/services/notes/github', `{"address":"${ADDRESS}","token":"two words"}`],
        ['PUT', '/api/v1/services/notes-2/github', `{"address":"${ADDRESS}","token":"github_pat_1"}`],
    ]);
    assert.deepStrictEqual([card.address, card.token, card.change, card.emitted], [ADDRESS, '', null, [['saved', '']]]);
});

test('one connected stands with its address, and waits for Save once something in it is changed', async function (t) {
    const asked = asked_mocked(t, [200, {}], [200, {}]);
    const card = await card_of({news: news_of({state: 'same'})});
    assert.deepStrictEqual([card.is_open, card.address, card.token, card.change, card.token_says], [true, ADDRESS, '', null, 'kept in Secrets']);
    card.address = 'https://github.com/you/other';
    assert.deepStrictEqual([card.change.changes, card.token_says], [['repository you/notes → you/other'], 'only for a private repository'], 'another repository has a token of its own');
    await card.change.save('notes');
    assert.deepStrictEqual(card.emitted, [['saved', '']], 'the page asks of another one by itself');

    // The same one with another token: nothing on the page changes that would have GitHub asked
    const renewed = await card_of({news: news_of({state: 'unknown', trouble: {said: 'expired', token: true}}), asked: true});
    assert.deepStrictEqual([renewed.token_says, renewed.focused], ['github_pat_…', ['token']], 'one that GitHub does not take is asked for anew');
    renewed.token = 'github_pat_2';
    await renewed.change.save('notes');
    assert.deepStrictEqual(asked[1], ['PUT', '/api/v1/services/notes/github', `{"address":"${ADDRESS}","token":"github_pat_2"}`]);
    assert.deepStrictEqual(renewed.emitted, [['saved', ''], ['look']]);
});

test('a repository is let go by its address taken away, and connected again with it there', async function (t) {
    const asked = asked_mocked(t, [500, {error: 'the disk is full'}], [200, {}]);
    const card = await card_of({news: news_of({state: 'same'})});
    card.click_away();
    assert.deepStrictEqual([card.is_open, card.change.changes, card.problem], [true, ['repository you/notes → none'], '']);
    assert.strictEqual(await card.change.save('notes'), 'The disk is full');
    assert.strictEqual(await card.change.save('notes'), '');
    assert.deepStrictEqual(asked, [['DELETE', '/api/v1/services/notes/github', undefined], ['DELETE', '/api/v1/services/notes/github', undefined]]);
    assert.deepStrictEqual([card.is_open, card.emitted], [false, [['saved', ADDRESS]]]);

    const again = await card_of({view: {name: 'notes', github: null}, before: ADDRESS});
    again.open();
    assert.deepStrictEqual([again.address, again.change.changes], [ADDRESS, ['repository none → you/notes']]);
    again.click_away();
    assert.deepStrictEqual([again.is_open, again.change], [false, null], 'taken away before it was saved, it is one line again');
});

test('what is typed and cancelled is gone, and one that is changed elsewhere is shown unless another is being typed', async function () {
    const {watch} = await component_from_file('service_github_card.js', 'service_github_card');
    const card = await card_of({});
    Object.assign(card, {address: 'https://github.com/you/other', token: 'github_pat_1'});
    card.change.cancel();
    assert.deepStrictEqual([card.address, card.token, card.change], [ADDRESS, '', null]);

    function changed_to(address) {
        const was = card.view.github;
        card.view = Object.assign({}, card.view, {github: address});
        watch['view.github'].call(card, address, was);
    }
    changed_to('https://github.com/you/moved');
    assert.deepStrictEqual([card.address, card.change], ['https://github.com/you/moved', null]);
    card.address = 'https://github.com/you/typed';
    changed_to(ADDRESS);
    assert.deepStrictEqual(card.change.changes, ['repository you/notes → you/typed']);
});

test('what is typed while it is being saved stays typed, for the next Save', async function (t) {
    asked_mocked(t, [200, {}]);
    const card = await card_of({view: {name: 'notes', github: null}});
    Object.assign(card, {address: 'you/notes', token: 'github_pat_1'});
    const saving = card.change.save('notes');
    card.token = 'github_pat_2';
    assert.strictEqual(await saving, '');
    assert.deepStrictEqual([card.address, card.token, card.change.changes], [ADDRESS, 'github_pat_2', ['token for GitHub changed']]);
});

test('the page hears of what is typed in it and not saved, and of nothing once it is', async function () {
    const {watch} = await component_from_file('service_github_card.js', 'service_github_card');
    const card = await card_of({});
    card.token = 'github_pat_1';
    watch.change.call(card, card.change);
    card.token = '';
    watch.change.call(card, card.change);
    assert.deepStrictEqual(card.emitted.map(v => [v[0], (v[1] === null) ? null : v[1].changes]), [['change', ['token for GitHub changed']], ['change', null]]);
});

// Four lines of it stood under a field that says already when one is needed
test('beside its field the way to a token is a link and what is pressed there', async function () {
    const github_token_hint = (await import('../src/main/public/github_token_hint.js')).default;
    async function hint_of(props) {
        const html = await renderToString(createSSRApp(github_token_hint, props));
        return html.replace(/<!--.*?-->/g, '').replace(/<[^>]*>/g, '').trim();
    }
    const given = {owner: 'you', repo: 'notes', folder: '', branch: null};
    assert.strictEqual(await hint_of({given, brief: true}), 'Make one on GitHub ↗ Only select repositories → notes → Generate token');
    assert.strictEqual(await hint_of({given: null, brief: true}), '', 'which repository is not known yet');
    assert.match(await hint_of({given}), /^Only for a private repository\. Make one on GitHub ↗: its form opens filled in\./, 'New service has no such field yet');
});

// The card of a service as its Settings give it; focused: the fields that were given the keyboard
async function card_of(props)
{
    const component = await component_from_file('service_github_card.js', 'service_github_card');
    const card = component_drive(component, Object.assign({view: {name: 'notes', type: 'shell', github: ADDRESS}}, props));
    card.focused = [];
    card.$refs = {address: {focus: () => card.focused.push('address')}, token: {focus: () => card.focused.push('token')}};
    card.$nextTick = function (then) {
        then();
    };
    component.watch.asked.handler.call(card, card.asked);
    return card;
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
