const assert = require('assert');
const fs = require('fs');
const path = require('path');
const test = require('node:test');

const ROOT = path.join(__dirname, '..');
const PUBLIC = path.join(ROOT, 'src', 'main', 'public');

// The page's own files and its modules', by name
function page_files()
{
    const modules = path.join(ROOT, 'modules');
    const folders = [PUBLIC, ...fs.readdirSync(modules).map(v => path.join(modules, v, 'ui')).filter(v => fs.existsSync(v))];
    return folders.flatMap(v => fs.readdirSync(v).filter(vv => vv.endsWith('.js')).map(vv => path.join(v, vv)));
}

// A bare pill has no dot, so "running" was a green frame on one page and a green dot with a word on
// the next. What is left of them says no state: how far an address reaches, and a sketch
test('a state is a dot and its word on every page', async function () {
    const bare = page_files().flatMap(function (file) {
        const lines = fs.readFileSync(file, 'utf8').split('\n');
        return lines.filter(v => /class="pill[ "]/.test(v)).map(v => `${path.basename(file)}: ${/class="pill.*?<\/span>/.exec(v)[0]}`);
    });
    assert.deepStrictEqual(bare, [
        'app_data_tab.js: class="pill" title="Kept in this browser; nothing is made behind it yet">sketch</span>',
        'firewall.js: class="pill" :class="row.reach.tone">{{ row.reach.text }}</span>',
    ]);
    const state_tone_of = (await import(path.join(PUBLIC, 'state_tone_of.js'))).default;
    const states = ['running', 'starting', 'stopping', 'failed', 'lost', 'stopped', '', undefined];
    assert.deepStrictEqual(states.map(state_tone_of), ['run', 'busy', 'busy', 'bad', 'bad', 'idle', 'idle', 'idle']);
});

// The Status column says it, in a word: the dot before the name said it again, and moved the names
// out from under their header
test('a container\'s state is said once in its row', function () {
    const docker = fs.readFileSync(path.join(ROOT, 'modules', 'docker', 'ui', 'docker.js'), 'utf8');
    assert.doesNotMatch(docker, /class="dot" :class="dot_of\(item\)"/);
});

// Room for the mark of a branch before every name of a list with no branches put the names 20 px to
// the right of their header
test('a list keeps room for a branch\'s mark only where a row has something under it', async function () {
    const {branched} = (await import(path.join(PUBLIC, 'items_view.js'))).default.computed;
    assert.strictEqual(branched.call({rows: [{children: 0}, {children: 0}]}), false);
    assert.strictEqual(branched.call({rows: [{children: 0}, {children: 1}]}), true);
    assert.match(fs.readFileSync(path.join(PUBLIC, 'items_view.js'), 'utf8'), /:branch="\(branched \? branch_of : null\)"/);
});
