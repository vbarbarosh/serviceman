const app_from_config = require('../src/main/src/helpers/app_from_config');
const app_github_put = require('../src/main/src/helpers/app_github_put');
const assert = require('assert');
const component_drive = require('./component_drive');
const config_from_json = require('../src/main/src/helpers/config_from_json');
const control_route_right = require('../src/main/src/helpers/control_route_right');
const fetch_host = require('./fetch_host');
const fs = require('fs');
const github_address_parse = require('../src/main/src/helpers/github_address_parse');
const os = require('os');
const path = require('path');
const profile_from_db = require('../src/main/src/helpers/profile_from_db');
const server_start = require('../src/main/src/helpers/server_start');
const test = require('node:test');
const zip_bytes = require('./fixtures/zip_bytes');

const PUBLIC = path.join(__dirname, '..', 'src', 'main', 'public');

// The form says an address is wrong before anything is sent, serviceman once it is: both read it
// with the same rules, each from a file of its own
test('an address on GitHub is read alike by serviceman and by its page', async function () {
    const page_parse = (await import(path.join(PUBLIC, 'github_address_parse.js'))).default;
    const table = [
        ['https://github.com/you/games', '', []],
        ['  http://www.github.com/you/games/  ', '', []],
        ['github.com/you/games.git', '', []],
        ['git@github.com:you/games.git', '', []],
        ['you/games', '', []],
        ['https://github.com/you/games?tab=readme-ov-file#play', '', []],
        ['https://github.com/you/games/tree/main', '/tree/main', ['main']],
        ['https://github.com/you/games/tree/main/arcade/', '/tree/main/arcade', ['main', 'arcade']],
        ['https://github.com/you/games/tree/main/my%20games', '/tree/main/my%20games', ['main', 'my games']],
        ['https://github.com/you/games/blob/main/arcade/index.html', '/tree/main/arcade', ['main', 'arcade']],
        ['https://github.com/you/games/blob/main/index.html#L7', '/tree/main', ['main']],
    ];
    for (const [text, under, words] of table) {
        const given = {address: `https://github.com/you/games${under}`, owner: 'you', repo: 'games', words};
        assert.deepStrictEqual(github_address_parse(text), given, text);
        assert.deepStrictEqual(page_parse(text), given, text);
    }
    const wrong = ['', 'games', 'https://github.com/you', 'https://github.com/you/games/issues', 'https://gitlab.com/you/games', 'https://github.com.example.com/you/games', 'https://example.com/github.com/you/games', 'https://github.com/you/games/tree/%zz', null, undefined];
    for (const text of wrong) {
        assert.deepStrictEqual([github_address_parse(text), page_parse(text)], [null, null], String(text));
    }
});

// What GitHub zips is served as it is there. With no index.html at the top of the repository
// serviceman writes one: it opens the one page there is, or lists them
test('a repository of pages answers at once: its one page opens, several are a list', async function (t) {
    const world = await world_start(t, {
        'you/games/archive/HEAD.zip': [
            {name: 'README.md', text: '# Games'},
            {name: 'arcade/snake/index.html', text: '<title>Snake</title>'},
            {name: 'arcade/snake/help/keys.html', text: '<title>Keys</title>'},
            {name: 'puzzle/<b>&"/index.html', text: '<title>Odd</title>'},
            {name: 'about.html', text: '<title>About</title>'},
            {name: 'CLAUDE.md', text: 'README.md', link: true},
        ],
        'you/one/archive/HEAD.zip': [{name: 'LICENSE', text: 'MIT'}, {name: 'arcade/pong/index.html', text: '<title>Pong</title>'}],
        'you/site/archive/HEAD.zip': [{name: 'index.html', text: '<title>Site</title>'}, {name: 'more/index.html', text: '<title>More</title>'}],
    });
    const made = await world.put('games', 'github.com/you/games/');
    assert.strictEqual(made.status, 201, made.body.error);
    assert.deepStrictEqual([made.body.made, made.body.address, made.body.files, made.body.service.github], [true, `http://games.localhost:${world.port}/`, 5, 'https://github.com/you/games'], 'the link and the page serviceman wrote are not counted');
    assert.deepStrictEqual(world.services()[1], {name: 'games', type: 'files', publish: {host: 'games.localhost'}, github: 'https://github.com/you/games'});
    assert.deepStrictEqual(world.asks, ['https://github.com/you/games/archive/HEAD.zip'], 'GitHub\'s own Download ZIP, asked once');

    const list = await world.visit('games', '/');
    assert.match(list.body, /<h1>you\/games<\/h1>\n<p>3 pages, as they are on <a href="https:\/\/github\.com\/you\/games">GitHub<\/a><\/p>/);
    const links = Array.from(list.body.matchAll(/<li><a href="([^"]+)"><b>(.*?)<\/b><span>(.*?)<\/span>/g), v => v.slice(1));
    assert.deepStrictEqual(links, [
        ['arcade/snake/index.html', 'snake', 'arcade/snake/index.html'],
        ['puzzle/%3Cb%3E%26%22/index.html', '&lt;b&gt;&amp;&quot;', 'puzzle/&lt;b&gt;&amp;&quot;/index.html'],
        ['about.html', 'about', 'about.html'],
    ], 'what is under a folder with an index.html is a part of that page');
    const titles = [];
    for (const [href] of links) {
        titles.push((await world.visit('games', `/${href}`)).body);
    }
    assert.deepStrictEqual(titles, ['<title>Snake</title>', '<title>Odd</title>', '<title>About</title>']);
    assert.strictEqual((await world.visit('games', '/README.md')).body, '# Games');
    assert.strictEqual((await world.visit('games', '/CLAUDE.md')).status, 404, 'a link is left out');

    // One page: on to it at once. An address the app does not have is answered with that page
    // too, and what it leads to from there is a file that is not there: it goes round no more
    assert.strictEqual((await world.put('one', 'you/one')).status, 201);
    for (const at of ['/', '/no/such']) {
        const page = await world.visit('one', at);
        assert.match(page.body, /<meta http-equiv="refresh" content="0; url=arcade\/pong\/index\.html">/, at);
    }
    assert.strictEqual((await world.visit('one', '/arcade/pong/index.html')).body, '<title>Pong</title>');
    assert.strictEqual((await world.visit('one', '/no/arcade/pong/index.html')).status, 404);

    // Its own index.html is left as it is
    assert.strictEqual((await world.put('site', 'you/site')).status, 201);
    assert.strictEqual((await world.visit('site', '/')).body, '<title>Site</title>');
});

test('the address of a folder takes that folder alone, on a branch with a / in its name too', async function (t) {
    const files = [
        {name: 'index.html', text: '<title>All</title>'},
        {name: 'arcade/snake/index.html', text: '<title>Snake</title>'},
        {name: 'arcade/snake/snake.js', text: 'play();'},
        {name: 'arcade-old/index.html', text: '<title>Old</title>'},
    ];
    const world = await world_start(t, {'you/games/archive/main.zip': files, 'you/games/archive/ui/new.zip': files});
    const made = await world.put('snake', 'https://github.com/you/games/blob/main/arcade/snake/index.html');
    assert.deepStrictEqual([made.status, made.body.files, made.body.service.github], [201, 2, 'https://github.com/you/games/tree/main/arcade/snake']);
    assert.strictEqual((await world.visit('snake', '/')).body, '<title>Snake</title>');
    assert.strictEqual((await world.visit('snake', '/snake.js')).body, 'play();');
    assert.strictEqual((await world.put('arcade', 'https://github.com/you/games/tree/ui/new/arcade')).body.files, 2, 'arcade-old is another folder');
    assert.match((await world.visit('arcade', '/')).body, /url=snake\/index\.html/);
    assert.strictEqual((await world.put('all', 'https://github.com/you/games/tree/main')).status, 201);
    assert.strictEqual((await world.visit('all', '/')).body, '<title>All</title>');
    assert.deepStrictEqual(world.asks.map(v => v.split('/archive/')[1]), ['main.zip', 'ui.zip', 'ui/new.zip', 'main.zip'], 'the branch is the shortest one GitHub has');
});

// Asked again with its own address, an app has what is on GitHub now, whole; anything else that
// asks for its name is told it is taken, and what GitHub no longer has changes nothing
test('an app from GitHub is taken again as it is there now', async function (t) {
    const zips = {
        'you/games/archive/HEAD.zip': [{name: 'index.html', text: '<title>Games 1</title>'}, {name: 'old.js', text: 'x'}],
        'you/other/archive/HEAD.zip': [{name: 'index.html', text: '<title>Other</title>'}],
    };
    const world = await world_start(t, zips);
    assert.strictEqual((await world.put('games', 'you/games')).status, 201);
    zips['you/games/archive/HEAD.zip'] = [{name: 'index.html', text: '<title>Games 2</title>'}];
    const again = await world.put('games', 'https://github.com/you/games');
    assert.deepStrictEqual([again.status, again.body.made], [200, false], again.body.error);
    assert.strictEqual((await world.visit('games', '/')).body, '<title>Games 2</title>');
    assert.strictEqual((await world.visit('games', '/old.js')).status, 404, 'the old version went whole');
    assert.strictEqual(world.services().length, 2, 'a known app is not written again');

    const asked = world.asks.length;
    for (const [name, address] of [['games', 'you/other'], ['games', 'https://github.com/you/games/tree/main'], ['far', 'you/games']]) {
        assert.deepStrictEqual(await world.put(name, address), {status: 409, body: {error: `${name} is taken: pick another name for the app`}});
    }
    assert.strictEqual(world.asks.length, asked, 'said before GitHub is asked');
    delete zips['you/games/archive/HEAD.zip'];
    assert.strictEqual((await world.put('games', 'you/games')).status, 404);
    assert.strictEqual((await world.visit('games', '/')).body, '<title>Games 2</title>');

    // Renamed, it is that repository's still
    zips['you/games/archive/HEAD.zip'] = [{name: 'index.html', text: '<title>Games 3</title>'}];
    const saved = await fetch_host({port: world.control, host: '127.0.0.1', path: '/api/v1/services/games', method: 'PUT', body: JSON.stringify({service: Object.assign({}, world.services()[1], {name: 'play'})})});
    assert.strictEqual(saved.status, 200, saved.body);
    assert.strictEqual((await world.put('play', 'you/games')).status, 200);
    assert.strictEqual((await world.visit('play', '/')).body, '<title>Games 3</title>');
});

test('what cannot be taken from GitHub is said, and nothing is made of it', async function (t) {
    const world = await world_start(t, {
        'you/readme/archive/HEAD.zip': [{name: 'README.md', text: '# Nothing to open'}],
        'you/games/archive/main.zip': [{name: 'arcade/README.md', text: '# Soon'}, {name: 'index.html', text: 'x'}],
        'you/busy/archive/HEAD.zip': () => new Response('x', {status: 503}),
        'you/page/archive/HEAD.zip': () => new Response('<!doctype html><title>Sign in</title>'),
        'you/cut/archive/HEAD.zip': zip_cut,
        // As fetch throws them: a name nobody answers for, and a host that refuses on each address
        'you/offline/archive/HEAD.zip': () => fetch_failed(new Error('getaddrinfo ENOTFOUND github.com')),
        'you/refused/archive/HEAD.zip': () => fetch_failed(Object.assign(new AggregateError([]), {code: 'ECONNREFUSED'})),
    });
    const answers = [];
    for (const address of ['you/none', 'https://github.com/you/games/tree/dev/arcade', 'https://github.com/you/games/tree/main/puzzle', 'https://github.com/you/games/tree/main/arcade', 'you/readme', 'you/busy', 'you/page', 'you/cut', 'you/offline', 'you/refused']) {
        const answer = await world.put('games', address);
        answers.push([address.replace('https://github.com/', ''), answer.status, answer.body.error]);
    }
    assert.deepStrictEqual(answers, [
        ['you/none', 404, 'GitHub has no public repository you/none: a private one needs a token'],
        ['you/games/tree/dev/arcade', 404, 'GitHub has no public repository you/games with a branch dev: a private one needs a token'],
        ['you/games/tree/main/puzzle', 400, 'you/games has no folder puzzle'],
        ['you/games/tree/main/arcade', 400, 'arcade of you/games has no page in it: not one .html file'],
        ['you/readme', 400, 'you/readme has no page in it: not one .html file'],
        ['you/busy', 502, 'GitHub answered 503 for you/busy: try again in a while'],
        ['you/page', 400, 'you/page: it is an HTML page, not a zip'],
        ['you/cut', 502, 'the zip of you/cut was not read whole: terminated'],
        ['you/offline', 502, 'GitHub could not be reached: getaddrinfo ENOTFOUND github.com'],
        ['you/refused', 502, 'GitHub could not be reached: ECONNREFUSED'],
    ]);

    // Nobody is asked about an address that names no repository, or for a name no app can have
    const asked = world.asks.length;
    for (const address of ['https://gitlab.com/you/games', 'http://127.0.0.1:3001/you/games', '', undefined]) {
        assert.deepStrictEqual(await world.put('games', address), {status: 400, body: {error: 'an app from GitHub starts with the address of its repository: https://github.com/you/games, or of a folder in it'}});
    }
    assert.strictEqual(world.asks.length, asked);
    assert.strictEqual((await fetch_host({port: world.control, host: '127.0.0.1', path: '/api/v1/apps/games/github'})).status, 405);
    await assert.rejects(app_github_put(world.app, 'games', 'https://github.com/you/games/tree/main', 10, new AbortController().signal), {status: 413, message: 'the zip of you/games was not read whole: the body is above 10 bytes'});

    assert.deepStrictEqual(world.services().map(v => v.name), ['far']);
    assert.deepStrictEqual(fs.readdirSync(world.dir).filter(v => v.startsWith('serviceman-zip-')), [], 'no zip is left behind');
});

test('an app from GitHub is the owner\'s to make, never a token\'s', async function (t) {
    const world = await world_start(t, {'you/games/archive/HEAD.zip': [{name: 'index.html', text: 'x'}]});
    const made = await fetch_host({port: world.control, host: '127.0.0.1', path: '/api/v1/tokens', method: 'POST', body: JSON.stringify({label: 'a box', remotes: [], rights: ['apps']})});
    const {token} = JSON.parse(made.body);
    assert.strictEqual(typeof token, 'string', made.body);
    assert.strictEqual((await world.put('games', 'you/games', token)).status, 403);
    assert.strictEqual((await world.put('games', 'you/games', null)).status, 401);
    assert.deepStrictEqual([world.asks, world.services().length], [[], 1]);
    assert.strictEqual(control_route_right('PUT', '/api/v1/apps/games/github'), null);
});

test('the config keeps the address of a repository one way, and takes no other', function () {
    function github_of(github, folder) {
        return config_from_json({services: [{name: 'games', type: 'files', publish: {host: 'games.test'}, folder, github}]}, '/srv').services[0].github;
    }
    assert.deepStrictEqual([undefined, null, 'you/games', 'https://github.com/you/games/tree/main/arcade/'].map(v => github_of(v)), [null, null, 'https://github.com/you/games', 'https://github.com/you/games/tree/main/arcade']);
    assert.strictEqual(github_of('you/games', 'my/games'), null, 'an update would take the place of a folder of the owner\'s own');
    assert.throws(() => github_of('https://gitlab.com/you/games'), /^Error: services\[0\]\.github: a repository on GitHub, like https:\/\/github\.com\/you\/games \(got "https:\/\/gitlab\.com\/you\/games"\)$/);
});

test('Update on an app\'s card takes it again, and that card says how it goes', async function (t) {
    let answer = [200, {name: 'games', made: false}];

    const service_cells = (await import(path.join(PUBLIC, 'service_cells.js'))).default;
    const services_pane = (await import(path.join(PUBLIC, 'services_pane.js'))).default;
    const games = {name: 'games', title: 'games', type: 'files', app_folder: null, github: 'https://github.com/you/games'};
    const other = Object.assign({}, games, {name: 'constructor'});
    const state = {services: [games, other], remotes: []};
    const pane = component_drive(services_pane, {state});
    const cells = component_drive(service_cells, {state, rows: [], updates: pane.updates});
    const asks = [];
    t.mock.method(globalThis, 'fetch', async function (address, options) {
        asks.push([options.method, address, options.body, cells.update_of('games'), cells.update_of('constructor').said]);
        return new Response(JSON.stringify(answer[1]), {status: answer[0]});
    });
    assert.deepStrictEqual(cells.update_of('games'), {busy: false, said: '', error: ''});
    await pane.github_update(games);
    assert.deepStrictEqual(asks, [['PUT', '/api/v1/apps/games/github', '{"address":"https://github.com/you/games"}', {busy: true, said: 'updating…', error: ''}, '']]);
    assert.deepStrictEqual(cells.update_of('games'), {busy: false, said: 'updated', error: ''});
    answer = [200, {name: 'games', made: false, taken: false}];
    await pane.github_update(games);
    assert.strictEqual(cells.update_of('games').said, 'nothing newer');
    answer = [404, {error: 'GitHub has no public repository you/games'}];
    await pane.github_update(games);
    assert.deepStrictEqual(cells.update_of('games'), {busy: false, said: 'not updated', error: 'GitHub has no public repository you/games'});
    assert.strictEqual(cells.update_of('constructor').said, '');
    assert.deepStrictEqual(pane.emitted, [['saved'], ['saved'], ['saved']], 'how it stands is read again after each');
});

test('Update on a card says what stays, and why it waits while the app\'s machine is away', async function () {
    const service_cells = (await import(path.join(PUBLIC, 'service_cells.js'))).default;
    const laptop = {name: 'laptop', phase: 'online'};
    const cells = component_drive(service_cells, {state: {services: [], remotes: [laptop]}, rows: [], updates: new Map()});
    const notes = {name: 'notes', type: 'shell', github: 'https://github.com/you/notes', remotes: ['laptop'], instances: [{remote: 'laptop'}]};
    const what = 'What is at https://github.com/you/notes now, in place of what';
    assert.strictEqual(cells.update_title(notes), `${what} notes has: its data/ stays as it is`);
    assert.strictEqual(cells.update_title(Object.assign({}, notes, {name: 'games', type: 'files', remotes: [], instances: []})), `${what} games has`);
    laptop.phase = 'offline';
    assert.strictEqual(cells.update_title(notes), 'laptop is offline: a new version can come once it is back');
    assert.match(service_cells.template, /:disabled="\(update_of\(row\.name\)\.busy \|\| \(service_version_waits\(row\.service, state\.remotes\) !== ''\)\)" :title="update_title\(row\.service\)"/);
});

// A serviceman with a service of another kind, far, and GitHub as it asks it: `zips` has the files
// of each zip by its address there, or a function that answers; for any other it is a 404, as
// GitHub has for a repository that is private or not there. `asks` keeps what it was asked.
async function world_start(t, zips)
{
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'serviceman-github-'));
    const config_path = path.join(dir, 'serviceman.json');
    const before = {SERVICEMAN_STATE_DIR: process.env.SERVICEMAN_STATE_DIR, TMPDIR: process.env.TMPDIR};
    const asks = [];
    fs.writeFileSync(config_path, JSON.stringify({
        listen: {host: '127.0.0.1', port: 0},
        control: {host: 'serviceman.localhost', port: 0},
        services: [{name: 'far', type: 'external', publish: {host: 'far.localhost'}, upstream: '127.0.0.1:1'}],
    }, null, 4));
    Object.assign(process.env, {SERVICEMAN_STATE_DIR: path.join(dir, 'data'), TMPDIR: dir});
    t.mock.method(globalThis, 'fetch', async function (address) {
        asks.push(address);
        const found = zips[address.replace('https://github.com/', '')];
        if (typeof found === 'function') {
            return found();
        }
        return (found === undefined) ? new Response('Not Found', {status: 404}) : new Response(github_zip(found));
    });
    const app = app_from_config(await profile_from_db(config_path));
    const servers = await server_start(app);
    const port = servers.server.address().port;
    const control = servers.control.address().port;
    t.after(function () {
        servers.server.close();
        servers.control.close();
        servers.server.closeAllConnections();
        servers.control.closeAllConnections();
        env_restore(before);
        fs.rmSync(dir, {recursive: true, force: true});
    });
    return {
        app,
        asks,
        control,
        dir,
        port,
        put: async function (name, address, token) {
            const answer = await fetch_host({port: control, host: '127.0.0.1', path: `/api/v1/apps/${name}/github`, method: 'PUT', body: JSON.stringify({address}), token});
            return {status: answer.status, body: JSON.parse(answer.body)};
        },
        services: function () {
            return JSON.parse(fs.readFileSync(config_path, 'utf8')).services;
        },
        visit: function (name, at) {
            return fetch_host({port, host: `${name}.localhost`, path: at, token: null});
        },
    };
}

function env_restore(before)
{
    for (const [key, value] of Object.entries(before)) {
        if (value === undefined) {
            delete process.env[key];
            continue;
        }
        process.env[key] = value;
    }
}

function fetch_failed(cause)
{
    throw Object.assign(new TypeError('fetch failed'), {cause});
}

// A zip whose connection breaks after its first bytes
function zip_cut()
{
    return new Response(new ReadableStream({
        pull: function (controller) {
            controller.enqueue(Buffer.from('PK'));
            controller.error(new Error('terminated'));
        },
    }));
}

// The zip GitHub makes of a repository: all of it in one folder, named after it and its commit
function github_zip(files)
{
    const top = 'games-0123456789abcdef/';
    return zip_bytes([{name: top, bytes: null}].concat(files.map(v => ({name: `${top}${v.name}`, bytes: Buffer.from(v.text), link: v.link}))));
}
