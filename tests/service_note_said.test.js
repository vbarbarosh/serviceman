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

test('starting: how long so far, the port it waits for, and its lines', async function () {
    const note = await said(program({phase: 'starting', doing: 'waiting for 127.0.0.1:8080: connect ECONNREFUSED', publish: {port: 8080}, said: ['a', 'b', 'c', 'load_tensors: done']}, {starting_ms: 12000}));
    assert.strictEqual(note.tone, 'acc');
    assert.strictEqual(note.title, 'Starting…, 12s');
    assert.deepStrictEqual(note.texts, ['Waiting for port 8080']);
    assert.deepStrictEqual(note.lines, ['b', 'c', 'load_tensors: done']);
    assert.strictEqual(note.action, 'logs');
});

// Each "Save and restart" moved the fields down by the note, and a second later back up
test('starting, on its Settings: said by the head alone, unless there is more to say than that', async function () {
    async function starting(fields, first) {
        const view = program(Object.assign({phase: 'starting', doing: 'starting container', publish: {port: 8080}, said: ['a']}, fields), Object.assign({starting_ms: 1200}, first));
        return said(view, MACHINE, {fields_below: true});
    }
    assert.strictEqual(await starting({}), null);
    assert.strictEqual((await starting({progress: .4, progress_text: 'Fetching nginx:1.27'})).progress, .4);
    assert.deepStrictEqual((await starting({}, {listens: {text: 'it listens on port 8099', ports: [8099]}})).ports, [8099], 'a port to take');
    assert.strictEqual((await starting({copy: {title: 'app.zip to vps1'}})).title, 'Updating…, 1s');
    assert.strictEqual((await said(program({doing: 'fetching nginx:1.27'}), MACHINE, {fields_below: true})).title, 'Fetching nginx:1.27');
    assert.strictEqual((await starting({phase: 'failed', doing: null}, {exit: 'code 1'})).tone, 'bad');

    const page = fs.readFileSync(path.join(__dirname, '..', 'src', 'main', 'public', 'serviceman.js'), 'utf8');
    assert.match(page, /<service-note [^>]*:lines_below="\(tab_now === 'logs'\)" :fields_below="\(tab_now === 'settings'\)"/);
});

// It was said to be down for as long as its next version was on its way to serviceman
test('work on one that runs says that it runs through it', async function () {
    const words = [];
    for (const doing of ['downloading from GitHub', 'checking the new version', 'uploading the new version to vps1', 'fetching nginx:1.27']) {
        const {title, texts} = await said(program({doing, publish: {port: 8080}}));
        assert.deepStrictEqual(texts, ['Still running'], doing);
        words.push(title);
    }
    assert.deepStrictEqual(words, ['Downloading from GitHub', 'Checking the new version', 'Uploading the new version to vps1', 'Fetching nginx:1.27']);
    const down = await said(program({phase: 'stopped', doing: 'installing the new version', publish: {port: 8080}}));
    assert.deepStrictEqual([down.title, down.texts], ['Installing the new version', ['Not running']]);
});

test('stopped: when, how long it ran, and whether a request starts it', async function () {
    const note = await said(program({phase: 'stopped', held: true, stopped_at: new Date(2026, 10, 19, 14, 18).getTime()}, {ran_ms: 3840000}));
    assert.strictEqual(note.tone, 'idle');
    assert.strictEqual(note.title, 'Stopped at 14:18');
    assert.deepStrictEqual(note.texts, ['Ran 1h 4m']);
    const asked = await said(program({phase: 'stopped', held: true, policy: {start: 'on_demand'}}));
    assert.deepStrictEqual([asked.title, asked.texts], ['Stopped', ['Starts on a request']]);
});

test('failed: how it ended and when, the starts in a row, that serviceman stopped trying', async function () {
    const note = await said(program({phase: 'failed', failures: 3, gave_up: true, said: ['main: error: unable to load model']}, {exit: 'code 1', stopped_at: new Date(2026, 10, 18, 14, 12).getTime()}));
    assert.strictEqual(note.tone, 'bad');
    assert.strictEqual(note.title, 'Failed: exit code 1');
    assert.deepStrictEqual(note.texts, ['At 18 Nov 14:12, 3 failed starts, no more retries']);
    assert.deepStrictEqual(note.lines, ['main: error: unable to load model']);
    const quiet = await said(program({name: 'llm', phase: 'failed', failures: 2, gave_up: true, error: 'llm: its program ended (code 1) before anything answered; gave up after 2 failed starts'}, {exit: 'code 1'}));
    assert.strictEqual(quiet.texts.at(-1), 'Its program ended (code 1) before anything answered', 'with no lines of its own, the reason, its name taken off');
});

// Nothing in its title says why, and its own lines may not either
test('one that failed and did not end says serviceman\'s reason over its last lines', async function () {
    const silent = {name: 'llm', phase: 'failed', said: ['a', 'b', 'c', 'waiting for the database'], stopped_at: null};
    const question = await said(program(Object.assign({error: 'nothing answered on 127.0.0.1:8080 — connect ECONNREFUSED 127.0.0.1:8080 — is publish.port (8080) the port it listens on inside?'}, silent)));
    assert.strictEqual(question.title, 'Failed');
    assert.deepStrictEqual(question.texts, ['Nothing answered on 127.0.0.1:8080 — connect ECONNREFUSED 127.0.0.1:8080 — is publish.port (8080) the port it listens on inside?']);
    assert.deepStrictEqual(question.lines, ['b', 'c', 'waiting for the database']);
    const statement = await said(program(Object.assign({error: 'llm: docker has no image like it'}, silent)));
    assert.deepStrictEqual(statement.texts, ['Docker has no image like it']);
});

test('on its Logs its lines stand under the note: it says the reason, not the lines again', async function () {
    const reason = 'llm: its program ended (code 1) before anything answered; gave up after 2 failed starts';
    const failed = await said(program({name: 'llm', phase: 'failed', failures: 2, gave_up: true, error: reason, said: ['main: error: unable to load model']}, {exit: 'code 1'}), MACHINE, {lines_below: true});
    assert.strictEqual(failed.title, 'Failed: exit code 1');
    assert.deepStrictEqual(failed.texts, ['2 failed starts, no more retries', 'Its program ended (code 1) before anything answered']);
    assert.deepStrictEqual(failed.lines, []);
    assert.strictEqual(failed.action, '', 'the way to its logs is under it too');
    const starting = await said(program({phase: 'starting', publish: {port: 8080}, said: ['a', 'b']}, {starting_ms: 12000}), MACHINE, {lines_below: true});
    assert.deepStrictEqual([starting.texts, starting.lines, starting.action], [['Waiting for port 8080'], [], '']);
    const away = await said(program({phase: 'lost'}), {name: 'vps1', phase: 'offline', left_at: null}, {lines_below: true});
    assert.strictEqual(away.action, 'machine', 'the way to its machine stays');
});

test('stopping badly over and over: how many times since when, the next try, how it ended', async function () {
    const note = await said(program({phase: 'failed'}, {restarts: 3, restarts_since: new Date(2026, 10, 19, 14, 2).getTime(), next_try_ms: 20000, ran_ms: 40000, exit: 'code 137'}));
    assert.strictEqual(note.tone, 'busy');
    assert.strictEqual(note.title, '3 restarts since 14:02, next try in 20s');
    assert.deepStrictEqual(note.texts, ['Last: exit code 137 after 40s']);
    const clean = await said(program({phase: 'stopped'}, {restarts: 3, restarts_since: new Date(2026, 10, 19, 14, 2).getTime(), next_try_ms: 4000, ran_ms: 1, exit: 'code 0'}));
    assert.strictEqual(clean.title, '3 restarts since 14:02, next try in 4s');
    assert.deepStrictEqual(clean.texts, ['Last: exit code 0 after 1ms'], 'a clean end is said by its code');
});

test('its machine away: since when, and the way to the machine', async function () {
    const note = await said(program({phase: 'lost'}), {name: 'vps1', phase: 'offline', left_at: new Date(2026, 10, 19, 13, 2).getTime()});
    assert.strictEqual(note.title, 'Machine offline since 13:02');
    assert.deepStrictEqual(note.texts, []);
    assert.strictEqual(note.action, 'machine');
});
