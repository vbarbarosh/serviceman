const assert = require('assert');
const component_drive = require('./component_drive');
const fs = require('fs');
const path = require('path');
const test = require('node:test');

const PUBLIC = path.join(__dirname, '..', 'src', 'main', 'public');
const GAMES = {name: 'games', type: 'files', publish: {host: 'games.localhost'}, github: 'https://github.com/you/games'};

// The page of an app from GitHub said "a folder of files, kept by serviceman", and Update was on
// its card on Apps alone: whoever opened its page saw neither the repository nor a way to take
// what was pushed to it
test('the page of an app from GitHub names its repository and updates from it', async function (t) {
    const asked = [];
    const page = await page_of(t, asked, {name: 'games', github: GAMES.github});
    assert.strictEqual(page.github_at, 'github.com/you/games');
    const going = page.github_update();
    assert.deepStrictEqual([page.github_now.busy, page.github_now.said, page.github_now.error], [true, '', '']);
    await going;
    assert.deepStrictEqual(asked, [{url: '/api/v1/apps/games/github', method: 'PUT', body: {address: GAMES.github}}]);
    assert.strictEqual(page.github_now.busy, false);
    assert.match(page.github_now.said, /^Updated at \d\d:\d\d: 1,204 files, 3\.1MB, as they are on GitHub now\.$/);

    const {template} = await component_from_file('serviceman.js', 'service_page');
    assert.match(template, /<button v-if="\(github_at !== ''\)" type="button" :disabled="github_now\.busy"[^>]*@click="github_update">/);
});

test('an update GitHub does not give says why, and says nothing on another service\'s page', async function (t) {
    const page = await page_of(t, [], {name: 'gone', github: 'https://github.com/you/gone'});
    await page.github_update();
    assert.deepStrictEqual([page.github_now.busy, page.github_now.said, page.github_now.error], [false, '', 'GitHub has no public repository you/gone']);
    page.view = {name: 'notes', github: null};
    assert.deepStrictEqual([page.github_at, page.github_now.error, page.github_now.said], ['', '', ''], 'the page walks between services');
});

test('its Settings hold the repository, and an app sent as a folder is given one there', async function () {
    const games = await form_of(GAMES);
    assert.deepStrictEqual(games.summary_of('runs', games.model).lines, ['kept by serviceman', 'from github.com/you/games']);
    assert.deepStrictEqual(games.problems, {});

    const notes = await form_of({name: 'notes', type: 'files', publish: {host: 'notes.localhost'}});
    assert.deepStrictEqual(notes.summary_of('runs', notes.model).lines, ['kept by serviceman']);
    notes.draft = Object.assign({}, notes.model, {github: 'github.com/you/notes/'});
    assert.deepStrictEqual([notes.foot_changes, notes.problems], [['none → from github.com/you/notes/'], {}]);
    assert.strictEqual(notes.entry_of(notes.draft).github, 'https://github.com/you/notes', 'as the config keeps it');
    notes.draft = Object.assign({}, notes.model, {github: 'https://gitlab.com/you/notes'});
    assert.match(notes.problems.github, /^A repository as the browser shows it, https:\/\/github\.com\/you\/games/);

    // A folder of the owner's own takes nothing from GitHub: Update would put a repository in its place
    notes.draft = Object.assign({}, notes.model, {github: 'github.com/you/notes', folder: 'sites/notes'});
    assert.deepStrictEqual([notes.entry_of(notes.draft).folder, notes.entry_of(notes.draft).github], ['sites/notes', undefined]);
});

// The service page's own code, over a stand-in for serviceman's answers
async function page_of(t, asked, view)
{
    t.mock.method(globalThis, 'fetch', async function (url, options) {
        asked.push({url, method: options.method, body: JSON.parse(options.body)});
        const is_gone = url.includes('/gone/');
        const said = is_gone ? {error: 'GitHub has no public repository you/gone'} : {files: 1204, bytes: 3250585};
        return {ok: (is_gone === false), status: is_gone ? 502 : 200, json: async () => said};
    });
    return component_drive(await component_from_file('serviceman.js', 'service_page'), {view, remotes: []});
}

// The form of a service as its Settings opens it
async function form_of(entry)
{
    return component_drive(await component_from_file('service_form.js', 'service_form'), {original: entry, names: [], remotes: [], tied: [], stands: 'served'});
}

// A component of a page file, which only a browser can import whole: the file's code, given what it
// imports, but for what only the page's import map finds
async function component_from_file(file, name)
{
    const text = fs.readFileSync(path.join(PUBLIC, file), 'utf8');
    const names = [];
    const values = [];
    for (const [, imported, from] of text.matchAll(/^import (\w+) from '([^']+)';$/gm)) {
        names.push(imported);
        values.push(await import(path.join(PUBLIC, from)).then(v => v.default, () => undefined));
    }
    const code = text.replace(/^import .*$/gm, '').replace(/^(const page = createApp|export default )/m, `return ${name};\n// $1`);
    return new Function(...names, `'use strict';\n${code}`)(...values);
}
