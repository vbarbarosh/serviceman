const assert = require('assert');
const component_drive = require('./component_drive.js');
const fs = require('fs');
const node_module = require('node:module');
const path = require('path');
const test = require('node:test');
const {createSSRApp} = require('vue');
const {pathToFileURL} = require('node:url');
const {renderToString} = require('vue/server-renderer');

const ROOT = path.join(__dirname, '..');
const PUBLIC = path.join(ROOT, 'src', 'main', 'public');

// The page imports a module's file by the name the server serves it at
node_module.registerHooks({
    resolve: function (specifier, context, next) {
        if (specifier === 'terminal/terminal.js') {
            return {url: 'data:text/javascript,export default {}', shortCircuit: true, format: 'module'};
        }
        return next(specifier, context);
    },
});

// A machine's Shell with these terminals, the answers its machine gives, in order, and what was
// asked of it
async function shell_open(t, names, answers)
{
    const {default: remote_shell} = await import(pathToFileURL(path.join(PUBLIC, 'remote_shell.js')));
    const fetch_before = globalThis.fetch;
    const asked = [];
    t.after(function () {
        globalThis.fetch = fetch_before;
    });
    globalThis.fetch = async function (url, options) {
        asked.push([url, options.method, options.body]);
        const answer = answers.shift();
        if (answer instanceof Error) {
            throw answer;
        }
        return {ok: answer.status === 200, status: answer.status, json: async () => answer.body};
    };
    const shell = component_drive(remote_shell, {view: {name: 'laptop'}});
    shell.items = names.map((v, i) => ({name: v, created_at: i, attached: 1}));
    shell.pick = names[0];
    return {shell, asked};
}

const URL_1 = '/api/v1/remotes/laptop/terminals/1/end';

test('× ends a terminal at once while nothing runs in it', async function (t) {
    const {shell, asked} = await shell_open(t, ['1', '2'], [{status: 200, body: {ended: true}}]);
    const ending = shell.click_end('1');
    assert.strictEqual(shell.ending, '1', 'its × waits for the machine');
    await ending;
    assert.deepStrictEqual(asked, [[URL_1, 'POST', '{"idle":true}']]);
    assert.deepStrictEqual([shell.shown.map(v => v.name), shell.pick, shell.ask_shown, shell.ending], [['2'], '2', null, '']);
});

test('× asks first where a program runs, by its name, and Cancel leaves both', async function (t) {
    const {shell, asked} = await shell_open(t, ['1', '2'], [
        {status: 200, body: {ended: false, running: ['node count.js']}},
        {status: 200, body: {ended: false, running: ['node count.js']}},
        {status: 200, body: {ended: true}},
    ]);
    await shell.click_end('1');
    assert.deepStrictEqual(shell.ask_shown, {name: '1', running: ['node count.js']});
    assert.deepStrictEqual(shell.shown.map(v => v.name), ['1', '2'], 'it stays where it was');
    shell.click_end_no();
    assert.strictEqual(shell.ask_shown, null);
    assert.strictEqual(asked.length, 1, 'nothing more is asked of the machine');

    await shell.click_end('1');
    await shell.click_end_yes();
    assert.deepStrictEqual(asked[2], [URL_1, 'POST', undefined], 'ended for good');
    assert.deepStrictEqual([shell.shown.map(v => v.name), shell.ask_shown], [['2'], null]);
});

// An agent from before the question knows nothing of it, and a link may drop: whether something
// runs is not known then, and a press is asked about all the same
test('× asks first where the machine cannot say what runs', async function (t) {
    const {shell} = await shell_open(t, ['1'], [
        {status: 400, body: {error: 'this agent knows nothing called "term_end_idle"'}},
        new TypeError('Failed to fetch'),
    ]);
    for (let i = 0; i < 2; i++) {
        await shell.click_end('1');
        assert.deepStrictEqual(shell.ask_shown, {name: '1', running: []});
        assert.strictEqual(shell.error, null, 'the raw words are not shown');
        shell.click_end_no();
    }
});

test('a question about a terminal goes with the terminal, and is not asked of the next of its name', async function (t) {
    const {shell} = await shell_open(t, ['1', '2'], [
        {status: 200, body: {ended: false, running: ['vim notes.txt']}},
        {status: 200, body: {ended: false, running: ['vim notes.txt']}},
    ]);
    // `exit` typed in it, or ended from elsewhere
    await shell.click_end('1');
    shell.items = shell.items.filter(v => v.name !== '1');
    shell.pick = '2';
    assert.strictEqual(shell.ask_shown, null);
    shell.items = [{name: '1', created_at: 9, attached: 1}, ...shell.items];
    await shell.click_end('1');
    shell.ended('1');
    shell.gone = [];
    assert.strictEqual(shell.ask_shown, null);
});

test('the question names the terminal and the first of what runs in it, and counts the others', async function () {
    const {default: remote_shell} = await import(pathToFileURL(path.join(PUBLIC, 'remote_shell.js')));
    const said = [];
    for (const asking of [
        {name: '1', running: []},
        {name: '1', running: ['vim notes.txt']},
        {name: '1', running: ['vim notes.txt', 'node count.js']},
        {name: 'work', running: ['a', 'b', 'c', 'd']},
    ]) {
        const html = await renderToString(createSSRApp(remote_shell.components['term-tabs'], {items: [], pick: null, machine: 'vps1', error: null, commands: [], asking, ending: ''}));
        said.push(html.slice(html.indexOf('role="alert">') + 'role="alert">'.length).replace(/<!--.*?-->|<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim());
    }
    assert.deepStrictEqual(said, [
        'Close 1 · Shell? Close Cancel',
        'Close 1 · Shell? Kills vim notes.txt Close Cancel',
        'Close 1 · Shell? Kills vim notes.txt +1 Close Cancel',
        'Close work? Kills a +3 Close Cancel',
    ]);
});

test('the question stands over the terminal, which keeps its size', async function () {
    const text = fs.readFileSync(path.join(PUBLIC, 'remote_shell.js'), 'utf8');
    assert.match(text, /<div v-if="\(asking !== null\)" class="term-ask" role="alert">/);
    assert.strictEqual(text.match(/<term-tabs [^>]*:asking="ask_shown" :ending="ending" [^>]*@end="click_end" @end_yes="click_end_yes" @end_no="click_end_no"/g).length, 2, 'with a terminal open and with none');
    const css = fs.readFileSync(path.join(PUBLIC, 'serviceman.css'), 'utf8');
    assert.match(css, /\n\.term-ask \{\n {4}position: relative;\n(?: {4}[^\n]+\n)*\}\n\n\.term-ask > div \{\n {4}position: absolute;\n/);
});
