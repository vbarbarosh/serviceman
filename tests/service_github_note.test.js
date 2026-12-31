const assert = require('assert');
const component_from_file = require('./component_from_file');
const path = require('path');
const test = require('node:test');
const {createSSRApp} = require('vue');
const {renderToString} = require('vue/server-renderer');

const PUBLIC = path.join(__dirname, '..', 'src', 'main', 'public');
const NOW = new Date(2030, 0, 2, 14, 5).getTime();
const LAST = {commit: 'ab12cd3'.padEnd(40, '0'), title: 'Time per round', at: new Date(2030, 0, 2, 13, 23).toISOString(), folder: ''};

test('what is newer on GitHub is counted, its last commit named, and one button takes it', async function () {
    assert.deepStrictEqual(await said({state: 'newer', newer: 2}), {
        tone: 'acc',
        icon: 'newer',
        title: '2 newer commits on GitHub',
        text: 'The last one: Time per round, committed at 13:23 to you/notes',
        lines: [],
        error: '',
        action: 'update',
        label: 'Update',
        is_first: true,
    });
    const rows = [];
    for (const changes of [{state: 'newer', newer: 1}, {state: 'newer', newer: null, last: Object.assign({}, LAST, {folder: 'web'})}, {state: 'apart', newer: 3}, {state: 'unknown'}, {state: 'absent'}, {state: 'older'}]) {
        const note = await said(changes);
        rows.push([note.title, note.text, note.label, note.is_first]);
    }
    assert.deepStrictEqual(rows, [
        ['1 newer commit on GitHub', 'Time per round, committed at 13:23 to you/notes', 'Update', true],
        ['Newer commits on GitHub', 'The last one: Time per round, committed at 13:23 to you/notes, in web', 'Update', true],
        ['3 newer commits on GitHub', 'The last one: Time per round, committed at 13:23 to you/notes. What runs here has commits that it has not: Update leaves them out.', 'Update', true],
        ['The last commit on GitHub: Time per round', 'Committed at 13:23 to you/notes. Which one runs here is not known: Update takes this one.', 'Update', true],
        ['What runs here is not on GitHub', 'The last commit there: Time per round, committed at 13:23 to you/notes', 'Take that one', false],
        ['What runs here is ahead of GitHub', 'The last commit there: Time per round, committed at 13:23 to you/notes', 'Take that one', false],
    ]);
});

test('nothing is said while nothing waits for a person', async function () {
    const service_github_note_said = await page_import('service_github_note_said.js');
    assert.strictEqual(service_github_note_said(null, null, NOW), null, 'GitHub has not been asked yet');
    assert.strictEqual(await said({state: 'same'}), null);
    assert.strictEqual(await said({state: 'same'}, {done: null, at: NOW, error: 'games is busy'}), null, 'refused, as another press took it');
});

test('a press says how it went: updated and when, that nothing was newer, or why not', async function () {
    const rows = [];
    for (const done of [{taken: true, data_files: null}, {taken: true, data_files: 3}, {taken: false}, {files: 12}]) {
        const note = await said({state: 'same'}, {done, at: NOW, error: ''});
        rows.push([note.title, note.text, note.action]);
    }
    assert.deepStrictEqual(rows, [
        ['Updated at 14:05', 'Time per round, committed at 13:23 to you/notes. Its data/ is as it was.', ''],
        ['Updated at 14:05', 'Time per round, committed at 13:23 to you/notes. Its data/ is as it was, and the one in the repository was left out.', ''],
        ['Nothing newer on GitHub', 'Time per round, committed at 13:23 to you/notes, runs here already', ''],
        ['Updated at 14:05', 'Time per round, committed at 13:23 to you/notes', ''],
    ]);
    const refused = await said({state: 'newer', newer: 1}, {done: null, at: NOW, error: 'notes is busy moving to vps2'});
    assert.deepStrictEqual([refused.title, refused.error, refused.label], ['1 newer commit on GitHub', 'notes is busy moving to vps2', 'Update']);
});

// It may have failed on another page, or with nobody looking
test('a version that failed says when, why and its last lines, until GitHub wants a token first', async function () {
    const failed = Object.assign({}, LAST, {at: new Date(2030, 0, 2, 14, 2).getTime(), error: 'the new version failed, and the version before is back', said: ['building', 'no such file: page.js']});
    const note = await said({state: 'newer', newer: 1, failed});
    assert.deepStrictEqual([note.tone, note.title, note.text, note.lines, note.action, note.label], ['bad', 'Not updated at 14:02: Time per round', 'The new version failed, and the version before is back', failed.said, 'update', 'Try again']);
    const no_app = Object.assign({}, failed, {error: 'lab of you/notes has no bin/run', said: []});
    assert.strictEqual((await said({state: 'newer', newer: 1, failed: no_app})).text, 'lab of you/notes has no bin/run', 'a name stays as it is written');
    const unread = {state: 'unknown', last: null, failed};
    assert.strictEqual((await said(Object.assign({trouble: {said: 'GitHub could not be reached', token: false}}, unread))).label, 'Try again');
    assert.strictEqual((await said(Object.assign({trouble: {said: 'GitHub does not take the token', token: true}}, unread))).label, 'New token…');
});

test('a GitHub that does not say what is there is asked again, or given a token', async function () {
    const rows = [];
    for (const [token, has_token] of [[true, true], [true, false], [false, true]]) {
        const note = await said({state: 'unknown', last: null, has_token, trouble: {said: 'its own words', token}});
        rows.push([note.tone, note.title, note.text, note.action, note.label]);
    }
    assert.deepStrictEqual(rows, [
        ['busy', 'GitHub does not show you/notes to serviceman', 'its own words', 'token', 'New token…'],
        ['busy', 'GitHub does not show you/notes to serviceman', 'its own words', 'token', 'Token…'],
        ['idle', 'What is on GitHub now is not known', 'its own words', 'look', 'Look again'],
    ]);
});

test('a commit is said by its first line and when it was made', async function () {
    const github_commit_said = await page_import('github_commit_said.js');
    function said_at(...at) {
        return github_commit_said(Object.assign({}, LAST, {at: new Date(...at).toISOString()}), NOW).made;
    }
    assert.deepStrictEqual([said_at(2030, 0, 2, 9, 7), said_at(2030, 0, 1, 23, 59), said_at(2029, 1, 3, 8, 0), said_at(2029, 0, 2, 13, 23), said_at(2019, 11, 31), said_at(2041, 5, 1)], [
        'committed at 09:07',
        'committed on 1 Jan at 23:59',
        'committed on 3 Feb at 08:00',
        'committed on 2 Jan 2029',
        'committed on 31 Dec 2019',
        'committed on 1 Jun 2041',
    ]);
    assert.strictEqual(github_commit_said(Object.assign({}, LAST, {title: ' '}), NOW).title, 'ab12cd3', 'one with no words is its first digits');
    assert.strictEqual(github_commit_said(Object.assign({}, LAST, {title: 'x'.repeat(100)}), NOW).title, 'x'.repeat(100));
    assert.strictEqual(github_commit_said(Object.assign({}, LAST, {title: 'x'.repeat(101)}), NOW).title, `${'x'.repeat(99)}…`);
});

test('the note is drawn with the words as they are, its button off while it works or cannot', async function () {
    const note = await said({state: 'newer', newer: 1, last: Object.assign({}, LAST, {title: '<b>Bold</b> {{ 1 + 1 }}'})}, {done: null, at: NOW, error: 'notes is busy'});
    const html = await drawn({note});
    assert.ok(html.includes('&lt;b&gt;Bold&lt;/b&gt; {{ 1 + 1 }}, committed at 13:23'), html);
    assert.ok(html.includes('Not updated: notes is busy'), html);
    assert.match(html, /<button type="button" class="primary">(?:<!--.*?-->)*Update<\/button>/);
    assert.match(await drawn({note, busy: true}), /<button type="button" class="primary" disabled><span class="spin"><\/span>Updating…<\/button>/);
    const waits = await drawn({note, waits: 'laptop is offline: a new version can come once it is back'});
    assert.match(waits, /<p>laptop is offline: a new version can come once it is back<\/p>/);
    assert.match(waits, /<button type="button" class="primary" disabled>/);

    // GitHub can be asked while the machine is away
    const unread = await said({state: 'unknown', last: null, trouble: {said: 'GitHub could not be reached', token: false}});
    assert.match(await drawn({note: unread, waits: 'laptop is offline'}), /<button type="button" class="">(?:<!--.*?-->)*Look again<\/button>/);
});

test('a new version waits for the machine its folder is on, and files serviceman keeps for none', async function () {
    const service_version_waits = await page_import('service_version_waits.js');
    const remotes = [{name: 'laptop', phase: 'offline', serviceman_here: true}, {name: 'vps1', phase: 'online'}];
    const notes = {type: 'shell', remotes: ['laptop'], instances: [{remote: null}], socket: null};
    assert.strictEqual(service_version_waits(notes, remotes), 'laptop is offline: a new version can come once it is back');
    assert.strictEqual(service_version_waits(Object.assign({}, notes, {remotes: ['vps1']}), remotes), '');
    assert.strictEqual(service_version_waits(Object.assign({}, notes, {type: 'files', remotes: []}), remotes), '');
    assert.strictEqual(service_version_waits(Object.assign({}, notes, {remotes: ['gone']}), remotes), '', 'a machine nobody knows is told on its own row');
});

// The note of a service that stands so with its repository (service_github_news)
async function said(changes, pressed = null)
{
    const service_github_note_said = await page_import('service_github_note_said.js');
    const news = Object.assign({address: 'https://github.com/you/notes', repository: 'you/notes', has_token: true, running: '1'.repeat(40), last: LAST, state: 'same', newer: null, trouble: null, failed: null}, changes);
    return service_github_note_said(news, pressed, NOW);
}

async function drawn(props)
{
    return await renderToString(createSSRApp(await component_from_file('service_github_note.js', 'service_github_note'), props));
}

async function page_import(name)
{
    return (await import(path.join(PUBLIC, name))).default;
}
