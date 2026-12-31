const assert = require('assert');
const component_drive = require('./component_drive');
const component_from_file = require('./component_from_file');
const test = require('node:test');

const GAMES = {name: 'games', type: 'files', publish: {host: 'games.localhost'}, github: 'https://github.com/you/games'};
const NOTES = {name: 'notes', type: 'shell', github: 'https://github.com/you/notes', version_folder: '/srv/notes', doing: null, instances: [], remotes: []};

// The page of an app from GitHub said "a folder of files, kept by serviceman", and Update was on
// its card alone: whoever opened its page saw neither the repository nor a way to take what was
// pushed to it
test('the page of an app from GitHub names its repository and updates from it', async function (t) {
    const asked = [];
    const page = await page_of(t, asked, {name: 'games', github: GAMES.github});
    assert.strictEqual(page.github_at, 'github.com/you/games');
    const going = page.github_update();
    assert.deepStrictEqual([page.renewed_now.busy, page.renewed_now.said, page.renewed_now.error], [true, '', '']);
    await going;
    assert.deepStrictEqual(asked, [{url: '/api/v1/apps/games/github', method: 'PUT', body: {address: GAMES.github}}]);
    assert.strictEqual(page.renewed_now.busy, false);
    assert.match(page.renewed_now.said, /^Updated at \d\d:\d\d: 1,204 files, 3\.1MB, as they are on GitHub now\.$/);

    const {template} = await component_from_file('serviceman.js', 'service_page');
    assert.match(template, /<button v-if="\(\(view\.type === 'files'\) && \(github_at !== ''\)\)" type="button" :disabled="renewed_now\.busy"[^>]*@click="github_update">/);
});

test('an update GitHub does not give says why, and says nothing on another service\'s page', async function (t) {
    const page = await page_of(t, [], {name: 'gone', github: 'https://github.com/you/gone'});
    await page.github_update();
    assert.deepStrictEqual([page.renewed_now.busy, page.renewed_now.said, page.renewed_now.error], [false, '', 'GitHub has no public repository you/gone']);
    page.view = {name: 'notes', github: null};
    assert.deepStrictEqual([page.github_at, page.renewed_now.error, page.renewed_now.said], ['', '', ''], 'the page walks between services');
});

// A page sent from this computer had New version… on its card alone
test('the page of an app sent as files takes its new version, picked there', async function (t) {
    globalThis.DataTransfer = class DataTransfer {};
    t.after(() => delete globalThis.DataTransfer);
    const asked = [];
    const page = component_drive(await component_from_file('serviceman.js', 'service_page'), {view: {name: 'my-site', github: null}, remotes: []});
    t.mock.method(globalThis, 'fetch', async function (url, options) {
        asked.push([options.method, url, page.renewed_now.busy]);
        return new Response(JSON.stringify({made: false, files: 1, bytes: 2048}), {status: 200});
    });
    const picker = {files: [new File(['<title>Two</title>'], 'draft.html')], value: 'draft.html'};
    await page.page_picked({target: picker});
    assert.deepStrictEqual(asked, [['PUT', '/api/v1/apps/my-site', true]], 'as itself, whatever the file is called');
    assert.match(page.renewed_now.said, /^Updated at \d\d:\d\d: one file, 2\.0KB, in the place of those it had\.$/);
    assert.strictEqual(picker.value, '', 'the same file can be picked again');

    picker.files = [];
    await page.page_picked({target: picker});
    assert.strictEqual(asked.length, 1, 'nothing picked, nothing sent');
    picker.files = [new File(['not a zip'], 'site.zip')];
    await page.page_picked({target: picker});
    assert.deepStrictEqual([asked.length, page.renewed_now.busy, page.renewed_now.said], [1, false, '']);
    assert.match(page.renewed_now.error, /^site\.zip: /);
});

test('a Save of its Settings leaves it its repository, and a clone may be given one of its own', async function () {
    const games = await form_of(GAMES);
    games.draft.title = 'Games';
    assert.deepStrictEqual([games.entry_of(games.draft), games.problems], [Object.assign({title: 'Games'}, GAMES), {}]);

    const notes = await form_of({name: 'notes', type: 'files', publish: {host: 'notes.localhost'}});
    notes.draft = Object.assign({}, notes.model, {github: 'github.com/you/notes/'});
    assert.deepStrictEqual(notes.problems, {});
    assert.strictEqual(notes.entry_of(notes.draft).github, 'https://github.com/you/notes', 'as the config keeps it');
    notes.draft = Object.assign({}, notes.model, {github: 'https://gitlab.com/you/notes'});
    assert.match(notes.problems.github, /^A repository as the browser shows it, https:\/\/github\.com\/you\/games/);

    // A folder of the owner's own takes nothing from GitHub: Update would put a repository in its place
    notes.draft = Object.assign({}, notes.model, {github: 'github.com/you/notes', folder: 'sites/notes'});
    assert.deepStrictEqual([notes.entry_of(notes.draft).folder, notes.entry_of(notes.draft).github], ['sites/notes', undefined]);
});

// A program had a new version from this computer or from a script alone, and what was pushed was
// told nowhere
test('the page of a program from GitHub says what is newer there, and one press takes it', async function (t) {
    const asked = [];
    const page = await github_of(t, asked, {
        'GET /api/v1/services/notes/github': [[200, news_of('newer', {newer: 2})], [200, news_of('same')]],
        'PUT /api/v1/apps/notes/github': [[200, {name: 'notes', made: false, taken: true, files: 1204, data_files: null}]],
    });
    assert.strictEqual(page.note, null, 'nothing is said before GitHub answers');
    await page.news_again();
    assert.deepStrictEqual([page.note.title, page.note.label], ['2 newer commits on GitHub', 'Update']);

    const going = page.act('update');
    assert.strictEqual(page.is_updating, true);
    await going;
    assert.deepStrictEqual(asked, [
        ['GET', '/api/v1/services/notes/github', undefined],
        ['PUT', '/api/v1/apps/notes/github', `{"address":"${NOTES.github}"}`],
        ['GET', '/api/v1/services/notes/github', undefined],
    ]);
    assert.deepStrictEqual([page.is_updating, page.emitted], [false, [['changed']]]);
    assert.match(page.note.title, /^Updated at \d\d:\d\d$/);

    // How its new version comes in is said in the same place, and what fills the window has none
    assert.strictEqual(Object.assign(page, {busy: true}).note, null);
    assert.strictEqual(Object.assign(page, {busy: false, shown: false}).note, null);

    // Files that are served have their button in the head
    assert.notStrictEqual(Object.assign(page, {shown: true}).note, null);
    assert.strictEqual(Object.assign(page, {view: Object.assign({}, NOTES, {type: 'files'})}).note, null);
});

test('a press that was refused says why, beside what is still there to take', async function (t) {
    const page = await github_of(t, [], {
        'GET /api/v1/services/notes/github': [[200, news_of('newer', {newer: 1})]],
        'PUT /api/v1/apps/notes/github': [[409, {error: 'notes is busy moving'}]],
    });
    await page.act('update');
    assert.deepStrictEqual([page.note.title, page.note.error, page.note.label], ['1 newer commit on GitHub', 'notes is busy moving', 'Update']);
    await page.look();
    assert.deepStrictEqual([page.note.title, page.note.error, page.is_looking], ['1 newer commit on GitHub', '', false], 'gone once GitHub is asked anew');
    page.act('token');
    assert.deepStrictEqual(page.emitted, [['changed'], ['token']]);
});

// Without a token GitHub answers 60 questions an hour, all of serviceman's apps together
test('GitHub is asked again each minute with a token, each fifth without one, and never over something typed', async function (t) {
    const asked = [];
    const page = await github_of(t, asked, {'GET /api/v1/services/notes/github': [[200, news_of('same')]]});
    async function asks_after(minutes, changes, focused = null) {
        document.activeElement = focused;
        Object.assign(page, {busy: false, shown: true, is_updating: false, news: news_of('same', {has_token: true}), news_at: Date.now() - minutes*60*1000}, changes);
        const before = asked.length;
        await page.news_again();
        return asked.length - before;
    }
    assert.deepStrictEqual([await asks_after(0), await asks_after(1), await asks_after(1, {news: null})], [0, 1, 1]);
    const is_public = {news: news_of('same')};
    assert.deepStrictEqual([await asks_after(1, is_public), await asks_after(4, is_public), await asks_after(5, is_public)], [0, 0, 1]);
    assert.deepStrictEqual([await asks_after(9, {busy: true}), await asks_after(9, {is_updating: true}), await asks_after(9, {shown: false})], [0, 0, 0]);
    assert.deepStrictEqual([await asks_after(9, {}, {tagName: 'INPUT'}), await asks_after(9, {}, {tagName: 'BUTTON'})], [0, 1]);
});

test('an answer that comes after a later one is dropped, and serviceman away leaves what was known', async function (t) {
    const page = await github_of(t, [], {});
    const waiting = [];
    t.mock.method(globalThis, 'fetch', () => new Promise((resolve, reject) => waiting.push({resolve: v => resolve(Response.json(v)), reject})));
    const first = page.news_read();
    const second = page.news_read();
    waiting[1].resolve(news_of('newer', {newer: 1}));
    await second;
    waiting[0].resolve(news_of('same'));
    await first;
    assert.strictEqual(page.news.state, 'newer');
    const third = page.news_read();
    waiting[2].reject(new TypeError('fetch failed'));
    await third;
    assert.strictEqual(page.news.state, 'newer');
});

// Asked at every start and stop, a program that fails over and over would use up GitHub's hour
test('GitHub is asked at once after a new version came, and when the page comes to where it is said', async function (t) {
    const asked = [];
    const page = await github_of(t, asked, {'GET /api/v1/services/notes/github': [[200, news_of('same')]]});
    const {watch} = await component_from_file('service_github.js', 'service_github');
    await page.news_again();
    watch.busy.call(page, true);
    watch.busy.call(page, false);
    assert.strictEqual(asked.length, 2);
    page.is_updating = true;
    watch.busy.call(page, false);
    assert.strictEqual(asked.length, 2, 'the press asks itself');
    page.is_updating = false;
    watch.shown.call(page);
    assert.strictEqual(asked.length, 2, 'asked just now');
    page.news_at = 0;
    watch.shown.call(page);
    assert.strictEqual(asked.length, 3);
    page.pressed = {done: {}, at: 1, error: ''};
    watch['view.github'].call(page);
    assert.deepStrictEqual([asked.length, page.news, page.pressed], [4, null, null], 'another repository');

    // Its card in Settings knows what the note knows
    watch.told.handler.call(page, page.told);
    assert.deepStrictEqual([watch.told.immediate, page.emitted], [true, [['told', {news: null, is_looking: false}]]]);

    const {template} = await component_from_file('serviceman.js', 'service_page');
    assert.match(template, /<service-github v-if="\(github_at !== ''\)" [^>]*:busy="\(\(view\.doing !== null\) \|\| version_busy \|\| renewed_now\.busy\)"/);
});

test('a repository is given to what takes a new version, never over a folder the config names', async function (t) {
    const page = await page_of(t, [], NOTES);
    const takes = [];
    for (const [view, original] of [
        [{type: 'files', version_folder: null}, null],
        [{type: 'files', version_folder: null}, {}],
        [{type: 'files', version_folder: null}, {folder: 'sites/games'}],
        [{type: 'shell', version_folder: '/srv/notes'}, null],
        [{type: 'shell', version_folder: null}, {}],
        [{type: 'docker', version_folder: null}, {}],
        [{type: 'docker', version_folder: '/srv/notes'}, {}],
    ]) {
        Object.assign(page, {view, original});
        takes.push(page.takes_github);
    }
    assert.deepStrictEqual(takes, [false, true, false, true, false, false, true]);
});

test('GitHub is asked where the page says how it stands: a program\'s note where it scrolls, files\' card in Settings', async function (t) {
    const page = await page_of(t, [], NOTES);
    const shown = {};
    for (const type of ['shell', 'files']) {
        shown[type] = [];
        for (const tab of ['overview', 'logs', 'settings', 'files', 'data', 'shell']) {
            Object.assign(page, {view: Object.assign({}, NOTES, {type}), tab});
            if (page.github_shown && (page.tab_now === tab)) {
                shown[type].push(tab);
            }
        }
    }
    assert.deepStrictEqual(shown, {shell: ['overview', 'settings', 'files', 'data'], files: ['settings']});
    Object.assign(page, {view: Object.assign({move: {going: {to: 'vps1'}}}, NOTES), tab: 'overview'});
    assert.strictEqual(page.github_shown, false, 'on its way to another machine its page says that alone');
});

test('its card stands among those of Settings, the page can lead to it, and what is typed in it is saved with the rest', async function (t) {
    const entry = {name: 'notes', type: 'shell', remote: 'laptop', cwd: '/srv/notes', command: 'bin/run', publish: {host: 'notes.localhost', port: 3000}, github: NOTES.github};
    const form = await form_of(entry);
    form.$slots = {github: function () {}, script: function () {}};
    form.$nextTick = async function () {};
    form.cards_lay();
    assert.deepStrictEqual(form.laid.map(v => v.cards), [['runs', 'policy'], ['env', 'address', 'name', 'github'], ['keep', 'ports', 'script']]);
    form.start = 'github';
    form.start_take();
    assert.deepStrictEqual([form.led_to, form.emitted], ['github', [['start_taken']]]);
    const {template} = await component_from_file('service_form.js', 'service_form');
    assert.match(template, /<slot v-if="BESIDE\.includes\(id\)" :name="id" :asked="\(led_to === id\)" :tried="tried" :take="beside_take"\/>/);

    // A token alone: nothing is written into the service itself
    const saved = [];
    let refusal = 'GitHub does not take this token';
    const change = {
        changes: ['token for GitHub changed'],
        problem: '',
        save: async function (name) {
            saved.push(name);
            if (refusal === '') {
                form.beside_take(null);
            }
            return refusal;
        },
        cancel: () => saved.push('cancelled'),
    };
    form.beside_take(change);
    assert.deepStrictEqual([form.foot_changes, form.save_way.says, form.save_way.restart], [change.changes, 'notes takes it at once.', false]);
    t.mock.timers.enable({apis: ['setTimeout']});
    await form.save(false);
    assert.deepStrictEqual([saved, form.note, form.bad, form.saved_says], [['notes'], refusal, true, '']);
    refusal = '';
    await form.save(false);
    assert.deepStrictEqual([saved, form.note, form.saved_says], [['notes', 'notes'], '', 'Saved']);
    form.beside_take(change);
    form.cancel();
    assert.deepStrictEqual(saved.slice(2), ['cancelled']);

    // What is wrong in it stops the whole Save
    form.beside_take(Object.assign({}, change, {problem: 'Which repository is the token for?'}));
    form.$el = {querySelector: () => null};
    await form.save(false);
    assert.deepStrictEqual([saved.length, form.note, form.bad], [3, 'Which repository is the token for?', true]);
    form.beside_take(null);

    // Another card saved leaves it the repository it has
    form.draft = Object.assign({}, form.model, {title: 'Notes in two columns'});
    assert.deepStrictEqual(form.entry_of(form.draft), Object.assign({}, entry, {title: 'Notes in two columns'}));

    // Another one is kept: the cards are read again, or they would write the one before back
    const asked = [];
    const page = await page_of(t, asked, NOTES);
    t.mock.method(globalThis, 'fetch', async function (url) {
        asked.push(url);
        return Response.json({config: {services: [entry]}});
    });
    await page.github_saved(NOTES.github);
    assert.deepStrictEqual([page.github_before, page.emitted, asked.length], [NOTES.github, [['changed']], 1]);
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

// How a service stands with its repository, as serviceman says it (service_github_news)
function news_of(state, changes)
{
    const last = {commit: '2'.repeat(40), title: 'Time per round', at: '2030-01-02T10:00:00Z', address: `${NOTES.github}/commit/${'2'.repeat(40)}`, folder: ''};
    return Object.assign({address: NOTES.github, repository: 'you/notes', has_token: false, running: '1'.repeat(40), last, state, newer: 0, trouble: null, failed: null}, changes);
}

// What the page of a program asks and says of its repository, over a stand-in for serviceman
//
//     asked      what it was asked, [method, address, body]
//     answers    [status, body] of each question in turn, by its method and address; the last one
//                goes on
async function github_of(t, asked, answers)
{
    globalThis.document = {activeElement: null};
    t.after(() => delete globalThis.document);
    t.mock.method(globalThis, 'fetch', async function (url, options) {
        asked.push([options.method, url, options.body]);
        const left = answers[`${options.method} ${url}`];
        const [status, body] = (left.length > 1) ? left.shift() : left[0];
        return Response.json(body, {status});
    });
    return component_drive(await component_from_file('service_github.js', 'service_github'), {view: NOTES, remotes: [], shown: true});
}

// The form of a service as its Settings opens it
async function form_of(entry)
{
    return component_drive(await component_from_file('service_form.js', 'service_form'), {original: entry, names: [], remotes: [], tied: [], stands: 'served'});
}
