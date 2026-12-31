const assert = require('assert');
const fs = require('fs');
const path = require('path');
const test = require('node:test');

const NOW = new Date(2026, 10, 19, 14, 20, 0).getTime();
const MACHINE = {name: 'vps1', phase: 'online', left_at: null};

async function said(view, machine, options)
{
    const service_note_said = (await import(path.join(__dirname, '..', 'src', 'main', 'public', 'service_note_said.js'))).default;
    return service_note_said(view, (machine === undefined) ? MACHINE : machine, NOW, options);
}

// A program as the status has it, with what each case changes
function program(fields, first)
{
    const copy = Object.assign({ran_ms: null, exit: null, restarts: 0, restarts_since: null, next_try_ms: null, starting_ms: null}, first);
    return Object.assign({type: 'shell', phase: 'running', doing: null, copy: null, progress: null, progress_text: null, said: [], held: false, stopped_at: null, failures: 0, gave_up: false, error: null, publish: {port: null}, policy: {start: 'always'}, instances: [copy]}, fields);
}

test('a program running as it should has no note', async function () {
    assert.strictEqual(await said(program({})), null);
    assert.strictEqual(await said(program({type: 'files'})), null);
});

test('starting: on which machine, how long so far, when it is up, and its lines', async function () {
    const note = await said(program({phase: 'starting', doing: 'waiting for an answer on 127.0.0.1:8080 — connect ECONNREFUSED', publish: {port: 8080}, said: ['a', 'b', 'c', 'load_tensors: done']}, {starting_ms: 12000}));
    assert.strictEqual(note.tone, 'acc');
    assert.strictEqual(note.title, 'Starting on vps1 · 12s so far');
    assert.strictEqual(note.text, 'It is up once it answers on port 8080.');
    assert.deepStrictEqual(note.lines, ['b', 'c', 'load_tensors: done']);
    assert.strictEqual(note.action, 'logs');
});

// Each "Save and restart" moved the fields down by the note, and a second later back up
test('starting, on its Settings: said by the head alone, unless there is more to say than that', async function () {
    async function starting(fields, first) {
        const view = program(Object.assign({phase: 'starting', doing: 'starting the container that is already here', publish: {port: 8080}, said: ['a']}, fields), Object.assign({starting_ms: 1200}, first));
        return said(view, MACHINE, {fields_below: true});
    }
    assert.strictEqual(await starting({}), null);
    assert.strictEqual((await starting({progress: .4, progress_text: 'Fetching nginx:1.27'})).progress, .4);
    assert.deepStrictEqual((await starting({}, {listens: {text: 'it listens on port 8099', ports: [8099]}})).ports, [8099], 'a port to take');
    assert.strictEqual((await starting({copy: {title: 'app.zip to vps1'}})).title, 'A new version on its way on vps1 · 1s so far');
    assert.strictEqual((await said(program({doing: 'fetching nginx:1.27'}), MACHINE, {fields_below: true})).title, 'Fetching nginx:1.27 on vps1');
    assert.strictEqual((await starting({phase: 'failed', doing: null}, {exit: 'code 1'})).tone, 'bad');

    const page = fs.readFileSync(path.join(__dirname, '..', 'src', 'main', 'public', 'serviceman.js'), 'utf8');
    assert.match(page, /<service-note [^>]*:lines_below="\(tab_now === 'logs'\)" :fields_below="\(tab_now === 'settings'\)"/);
});

// It was said to be down for as long as its next version was on its way to serviceman
test('work on one that runs says that it runs through it, and names a machine once', async function () {
    const words = [];
    for (const doing of ['fetching its new version from GitHub', 'checking its new version', 'sending its new version to vps1', 'fetching nginx:1.27']) {
        const {title, text} = await said(program({doing, publish: {port: 8080}}));
        assert.strictEqual(text, 'It runs as it did meanwhile.', doing);
        words.push(title);
    }
    assert.deepStrictEqual(words, ['Fetching its new version from GitHub', 'Checking its new version on vps1', 'Sending its new version to vps1', 'Fetching nginx:1.27 on vps1']);
    const down = await said(program({phase: 'stopped', doing: 'taking its new version', publish: {port: 8080}}));
    assert.deepStrictEqual([down.title, down.text], ['Taking its new version on vps1', 'It is up once it answers on port 8080.']);
});

test('stopped by you: when, how long it ran, and that nothing but Start starts it', async function () {
    const note = await said(program({phase: 'stopped', held: true, stopped_at: new Date(2026, 10, 19, 14, 18).getTime()}, {ran_ms: 3840000}));
    assert.strictEqual(note.tone, 'idle');
    assert.strictEqual(note.title, 'Stopped by you at 14:18');
    assert.strictEqual(note.text, 'It ran 1h 4m. It stays stopped until you start it; a Save or its machine coming back does not start it.');
});

test('failed: how it ended and when, the starts in a row, that serviceman stopped trying', async function () {
    const note = await said(program({phase: 'failed', failures: 3, gave_up: true, said: ['main: error: unable to load model']}, {exit: 'code 1', stopped_at: new Date(2026, 10, 18, 14, 12).getTime()}));
    assert.strictEqual(note.tone, 'bad');
    assert.strictEqual(note.title, 'It ended with code 1 at 18 Nov 14:12, 3 starts in a row; serviceman stopped trying');
    assert.strictEqual(note.text, 'Its last lines:');
    assert.deepStrictEqual(note.lines, ['main: error: unable to load model']);
    const quiet = await said(program({name: 'llm', phase: 'failed', failures: 2, gave_up: true, error: 'llm: its program ended (code 1) before anything answered — serviceman stopped trying after 2 starts in a row that failed'}, {exit: 'code 1'}));
    assert.strictEqual(quiet.text, 'Its program ended (code 1) before anything answered', 'with no lines of its own, the reason, its name taken off');
});

// Nothing in its title says why, and its own lines may not either
test('one that failed and did not end says serviceman\'s reason over its last lines', async function () {
    const silent = {name: 'llm', phase: 'failed', said: ['a', 'b', 'c', 'waiting for the database'], stopped_at: null};
    const question = await said(program(Object.assign({error: 'nothing answered on 127.0.0.1:8080 — connect ECONNREFUSED 127.0.0.1:8080 — is publish.port (8080) the port it listens on inside?'}, silent)));
    assert.strictEqual(question.title, 'It failed');
    assert.strictEqual(question.text, 'Nothing answered on 127.0.0.1:8080 — connect ECONNREFUSED 127.0.0.1:8080 — is publish.port (8080) the port it listens on inside? Its last lines:');
    assert.deepStrictEqual(question.lines, ['b', 'c', 'waiting for the database']);
    const statement = await said(program(Object.assign({error: 'llm: docker has no image like it'}, silent)));
    assert.strictEqual(statement.text, 'Docker has no image like it. Its last lines:');
});

test('on its Logs its lines stand under the note: it says the reason, not the lines again', async function () {
    const reason = 'llm: its program ended (code 1) before anything answered — serviceman stopped trying after 2 starts in a row that failed';
    const failed = await said(program({name: 'llm', phase: 'failed', failures: 2, gave_up: true, error: reason, said: ['main: error: unable to load model']}, {exit: 'code 1'}), MACHINE, {lines_below: true});
    assert.strictEqual(failed.title, 'It ended with code 1, 2 starts in a row; serviceman stopped trying');
    assert.strictEqual(failed.text, 'Its program ended (code 1) before anything answered');
    assert.deepStrictEqual(failed.lines, []);
    assert.strictEqual(failed.action, '', 'the way to its logs is under it too');
    const starting = await said(program({phase: 'starting', publish: {port: 8080}, said: ['a', 'b']}, {starting_ms: 12000}), MACHINE, {lines_below: true});
    assert.deepStrictEqual([starting.text, starting.lines, starting.action], ['It is up once it answers on port 8080.', [], '']);
    const away = await said(program({phase: 'lost'}), {name: 'vps1', phase: 'offline', left_at: null}, {lines_below: true});
    assert.strictEqual(away.action, 'machine', 'the way to its machine stays');
});

test('stopping badly over and over: how many times since when, the next try, how it ended', async function () {
    const note = await said(program({phase: 'failed'}, {restarts: 3, restarts_since: new Date(2026, 10, 19, 14, 2).getTime(), next_try_ms: 20000, ran_ms: 40000, exit: 'code 137'}));
    assert.strictEqual(note.tone, 'busy');
    assert.strictEqual(note.title, 'It stopped badly 3 times since 14:02; the next try in 20s');
    assert.strictEqual(note.text, 'The last time it ended with code 137 after 40s. Stop ends it now.');
    const clean = await said(program({phase: 'stopped'}, {restarts: 3, restarts_since: new Date(2026, 10, 19, 14, 2).getTime(), next_try_ms: 4000, ran_ms: 1, exit: 'code 0'}));
    assert.strictEqual(clean.title, 'It stopped 3 times since 14:02; the next try in 4s', 'a clean end is not a bad one');
});

test('its machine away: since when, and the way to the machine', async function () {
    const note = await said(program({phase: 'lost'}), {name: 'vps1', phase: 'offline', left_at: new Date(2026, 10, 19, 13, 2).getTime()});
    assert.strictEqual(note.title, 'vps1 is offline since 13:02');
    assert.strictEqual(note.text, 'serviceman takes it up there as soon as the machine dials in again. Nothing is lost: its settings wait here.');
    assert.strictEqual(note.action, 'machine');
});
