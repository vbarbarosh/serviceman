const assert = require('assert');
const config_from_json = require('../src/main/src/helpers/config_from_json');
const control_route_right = require('../src/main/src/helpers/control_route_right');
const crypto = require('crypto');
const fetch_host = require('./fetch_host');
const free_port = require('./free_port');
const fs = require('fs');
const github_address_parse = require('../src/main/src/helpers/github_address_parse');
const github_commit_last = require('../src/main/src/helpers/github_commit_last');
const github_stand = require('./github_stand');
const github_token_name = require('../src/main/src/helpers/github_token_name');
const http = require('http');
const os = require('os');
const path = require('path');
const service_commits = require('../src/main/src/helpers/service_commits');
const service_github_news = require('../src/main/src/helpers/service_github_news');
const service_github_replace = require('../src/main/src/helpers/service_github_replace');
const story_rig = require('./stories/story_rig');
const test = require('node:test');
const zip_bytes = require('./fixtures/zip_bytes');

const TOKEN = crypto.randomBytes(16).toString('hex');
const GITHUB_TOKEN = 'github_pat_11ABCDEFG0secret';
const ADDRESS = 'https://github.com/you/notes';

// The line the New service form gives an app folder
const SETUP_LINE = 'if [ -e bin/configure ]; then bin/configure; fi && if [ -e bin/build ]; then bin/build; fi';

test('an app folder takes the last commit of its private repository when it is asked to', async function (t) {
    const world = await world_start(t);
    const {rig, github} = world;
    const pid = await visit(world, '/pid');
    const first = github.push('you/notes', {title: 'Notes in two columns', at: '2030-01-02T10:00:00Z', files: version('v2', {'data/notes.txt': 'an example'})});

    const refused = await rig.call('GET', '/api/v1/services/notes/github');
    assert.deepStrictEqual([refused.status, refused.body.error], [404, 'notes has no repository on GitHub']);
    const connected = await rig.call('PUT', '/api/v1/services/notes/github', {address: 'you/notes', token: ` ${GITHUB_TOKEN}\n`});
    assert.strictEqual(connected.status, 200, JSON.stringify(connected.body));
    assert.strictEqual(entry_of(world).github, ADDRESS);
    assert.strictEqual(await visit(world, '/pid'), pid, 'the app goes on as it runs');
    assert.deepStrictEqual(await news(world), {
        address: ADDRESS,
        repository: 'you/notes',
        has_token: true,
        running: null,
        last: {commit: first, title: 'Notes in two columns', at: '2030-01-02T10:00:00Z', address: `${ADDRESS}/commit/${first}`, folder: ''},
        state: 'unknown',
        newer: null,
        trouble: null,
        failed: null,
    });
    assert.strictEqual(await visit(world), 'v1 configured, data: hers', 'nothing is taken unasked');

    const taken = await update(world);
    assert.deepStrictEqual([taken.status, taken.body.taken, taken.body.commit.commit, taken.body.made], [200, true, first, false], JSON.stringify(taken.body));
    assert.deepStrictEqual([taken.body.data_files, taken.body.data_dropped], [1, false], 'the data/ of the repository is left out');
    assert.strictEqual(await visit(world), 'v2 configured, data: hers');
    assert.deepStrictEqual([(await news(world)).state, (await news(world)).running], ['same', first]);

    // Two more are pushed: said, and the last one is what comes
    github.push('you/notes', {title: 'Half of it', files: version('v3')});
    const last = github.push('you/notes', {title: 'Time per round', files: version('v4')});
    const said = await news(world);
    assert.deepStrictEqual([said.state, said.newer, said.last.title, said.running], ['newer', 2, 'Time per round', first]);
    assert.strictEqual((await update(world)).status, 200);
    assert.strictEqual(await visit(world), 'v4 configured, data: hers');

    // Nothing newer is there: the app is not stopped for it
    const before = await visit(world, '/pid');
    const again = await update(world);
    assert.deepStrictEqual([again.status, again.body.taken, again.body.commit.commit], [200, false, last]);
    assert.strictEqual(await visit(world, '/pid'), before);

    // The token went to GitHub's API and nowhere else: neither where its zips are, nor to a page
    assert.deepStrictEqual(github.asks.filter(v => (v[1] !== GITHUB_TOKEN)).map(v => v[0]), [first, last].map(v => `/you/notes/codeload/${v}`));
    assert.deepStrictEqual((await rig.call('GET', '/api/v1/secrets')).body.global, [{name: 'github-you.notes', length: GITHUB_TOKEN.length, given_to: [], github: ['notes']}]);
    assert.strictEqual(rig.lines.some(v => v.includes('github_pat')), false, 'no line of the log has it');
    assert.strictEqual(fs.readFileSync(rig.config_path, 'utf8').includes('github_pat'), false, 'nor has the config');
});

test('a commit that does not build leaves the version before running, and why is told until another one comes', async function (t) {
    const world = await world_start(t, {connected: true});
    const {github} = world;
    const good = github.push('you/notes', {title: 'Good', files: version('v2')});
    assert.strictEqual((await update(world)).status, 200);

    const bad = github.push('you/notes', {title: 'Bad', files: version('v3', {'bin/build': '#!/bin/sh\necho "building"\necho "no such file: page.js" >&2\nexit 1\n'})});
    const failed = await update(world);
    assert.deepStrictEqual([failed.status, failed.body.kept, failed.body.step], [502, 'old', 'configure'], JSON.stringify(failed.body));
    assert.strictEqual(await visit(world), 'v2 configured, data: hers');
    const said = await news(world);
    assert.deepStrictEqual([said.state, said.newer, said.running], ['newer', 1, good]);
    assert.deepStrictEqual([said.failed.commit, said.failed.title, said.failed.error, said.failed.kept], [bad, 'Bad', failed.body.error, 'old']);
    assert.deepStrictEqual(said.failed.said.slice(-2), ['building', 'no such file: page.js']);

    // A newer one has not been tried yet; once it runs, the failure is history
    github.push('you/notes', {title: 'Mended', files: version('v4')});
    assert.deepStrictEqual([(await news(world)).failed, (await news(world)).newer], [null, 2]);
    assert.strictEqual((await update(world)).status, 200);
    assert.strictEqual(await visit(world), 'v4 configured, data: hers');
    assert.strictEqual(JSON.parse(fs.readFileSync(path.join(world.rig.dir, 'state', 'commits.json'), 'utf8')).notes.failed, null);
});

test('two who press at once get one new version, and one who leaves gets it as well', async function (t) {
    const world = await world_start(t, {connected: true});
    const {rig, github} = world;
    github.push('you/notes', {title: 'First', files: version('v2', {'bin/build': '#!/bin/sh\nsleep 1\n'})});
    const answers = await Promise.all([update(world), update(world)]);
    assert.deepStrictEqual(answers.map(v => v.status).sort(), [200, 409], JSON.stringify(answers.map(v => v.body)));
    assert.match(answers.find(v => v.status === 409).body.error, /^notes is busy fetching its new version from GitHub: try again when it is done$/);
    assert.strictEqual(await visit(world), 'v2 configured, data: hers');
    assert.strictEqual((await news(world)).failed, null, 'the one refused is no failure of the commit');

    github.push('you/notes', {title: 'Second', files: version('v3', {'bin/build': '#!/bin/sh\nsleep 1\n'})});
    const left = http.request({port: rig.control_port, host: '127.0.0.1', path: '/api/v1/apps/notes/github', method: 'PUT', headers: {host: 'serviceman.localhost', authorization: `Bearer ${fetch_host.OWNER_TOKEN}`}});
    left.on('error', () => null);
    left.end(JSON.stringify({address: ADDRESS}));
    await rig.until(async () => (await service_of(world)).doing !== null, 'it is on its way');
    left.destroy();
    await rig.until(async () => (await visit(world)) === 'v3 configured, data: hers', 'the new version runs');
    await rig.until(async () => (await news(world)).state === 'same', 'and it is known which');
});

// What was asked for was of the app as it stood then: it may have another folder now, or none
test('an app changed while its new version is on the way stays as it is', async function (t) {
    const world = await world_start(t, {connected: true});
    const {rig, github} = world;
    const {cwd} = entry_of(world);
    github.push('you/notes', {title: 'First', files: version('v2')});
    github.answer = async function (req, res, answer_own) {
        if (req.url.includes('/codeload/')) {
            const saved = await rig.call('PUT', '/api/v1/services/notes', {service: Object.assign(entry_of(world), {cwd: `${cwd}/../notes`})});
            assert.strictEqual(saved.status, 200, JSON.stringify(saved.body));
        }
        answer_own();
    };
    const refused = await update(world);
    assert.deepStrictEqual([refused.status, refused.body.error], [409, 'notes was changed while its new version was fetched: try again']);
    assert.strictEqual(await visit(world), 'v1 configured, data: hers');
    github.answer = null;
    assert.strictEqual((await update(world)).status, 200);
    assert.strictEqual(await visit(world), 'v2 configured, data: hers');
});

test('a zip that is too big is refused, and none is left behind', async function (t) {
    const github = await github_stand(t);
    const {TMPDIR} = process.env;
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'serviceman-github-'));
    process.env.TMPDIR = dir;
    t.after(function () {
        if (TMPDIR === undefined) {
            delete process.env.TMPDIR;
        }
        else {
            process.env.TMPDIR = TMPDIR;
        }
        fs.rmSync(dir, {recursive: true, force: true});
    });
    github.repository_add('you/notes');
    const commit = github.push('you/notes', {title: 'First', files: version('v2')});
    const service = {name: 'notes', github: ADDRESS, state: {work: null, doing: null}};
    const app = {state_dir: path.join(dir, 'state'), service_by_name: {notes: service}};
    await assert.rejects(service_github_replace(app, service, 10), {status: 413, message: 'the zip of you/notes was not read whole: the body is above 10 bytes'});
    assert.deepStrictEqual([service.state, service_commits.of(app, 'notes').failed.commit], [{work: null, doing: null}, commit]);
    assert.deepStrictEqual(fs.readdirSync(dir), ['state']);
});

test('what is no app folder there is refused before the app is touched, and said by the repository', async function (t) {
    const world = await world_start(t, {connected: true});
    const pid = await visit(world, '/pid');
    world.github.push('you/notes', {title: 'A page', files: {'index.html': 'x'}});
    const refused = await update(world);
    assert.deepStrictEqual([refused.status, refused.body], [400, {error: 'you/notes has no bin/run, at its top or in its one folder: an app folder starts with it.'}]);
    assert.strictEqual(await visit(world, '/pid'), pid);
    assert.strictEqual((await news(world)).failed.error, refused.body.error);
});

// A repository may hold several apps, each in a folder of its own
test('an app folder is taken from one folder of a repository, and a commit beside it is no news', async function (t) {
    const world = await world_start(t);
    const {rig, github} = world;
    function repository(lab, site) {
        return Object.assign({'site/index.html': site}, Object.fromEntries(Object.entries(version(lab)).map(v => [`tools/notes/${v[0]}`, v[1]])));
    }
    const address = `${ADDRESS}/tree/main/tools/notes`;
    const first = github.push('you/notes', {title: 'Two apps', files: repository('v2', 'one')});
    github.push('you/notes', {title: 'The site alone', files: repository('v2', 'two')});
    assert.strictEqual((await rig.call('PUT', '/api/v1/services/notes/github', {address, token: GITHUB_TOKEN})).status, 200);
    const taken = await rig.call('PUT', '/api/v1/apps/notes/github', {address});
    assert.deepStrictEqual([taken.status, taken.body.commit.commit], [200, first], JSON.stringify(taken.body));
    assert.strictEqual(await visit(world), 'v2 configured, data: hers');
    assert.strictEqual(fs.existsSync(path.join(world.folder, 'site')), false);

    github.push('you/notes', {title: 'The site again', files: repository('v2', 'three')});
    assert.deepStrictEqual([(await news(world)).state, (await news(world)).last.title], ['same', 'Two apps']);
    github.push('you/notes', {title: 'And the app', files: repository('v3', 'three')});
    const said = await news(world);
    assert.deepStrictEqual([said.state, said.newer, said.last.title], ['newer', null, 'And the app'], 'how many changed the folder is not known');
    const missing = await rig.call('PUT', '/api/v1/services/notes/github', {address: `${ADDRESS}/tree/main/tools/lab`});
    assert.deepStrictEqual([missing.status, missing.body.error], [404, 'you/notes has no folder tools/lab']);
    assert.strictEqual(entry_of(world).github, address, 'and nothing is saved');
});

test('the commit that runs is known from any zip git made, goes with a new name, and is gone with the app', async function (t) {
    const world = await world_start(t, {connected: true});
    const {rig, github} = world;
    const commit = github.push('you/notes', {title: 'First', files: version('v2')});
    const files = Object.entries(version('v2')).map(v => ({name: v[0], bytes: Buffer.from(v[1]), mode: 0o755}));
    async function zip_put(zip) {
        const answer = await fetch_host({port: rig.control_port, host: 'serviceman.localhost', method: 'PUT', path: '/api/v1/services/notes/zip', body: zip});
        assert.strictEqual(answer.status, 200, answer.body);
        return (await news(world)).running;
    }

    // What `git archive` makes, a zip from a file manager, one with a comment of its own
    assert.strictEqual(await zip_put(zip_bytes(files, {comment: commit})), commit);
    assert.strictEqual(await zip_put(zip_bytes(files)), null);
    assert.strictEqual(await zip_put(zip_bytes(files, {comment: 'made on a Friday, at the end of the week'})), null);
    assert.strictEqual(await zip_put(zip_bytes(files, {comment: commit})), commit);

    // Files the page sent one by one are of no commit
    version_write(`${world.folder}.new`, version('v3'));
    assert.strictEqual((await rig.call('POST', '/api/v1/services/notes/replace')).status, 200);
    assert.strictEqual((await news(world)).running, null);

    await zip_put(zip_bytes(files, {comment: commit}));
    assert.strictEqual((await rig.call('PUT', '/api/v1/services/notes', {service: Object.assign(entry_of(world), {name: 'pages'})})).status, 200);
    assert.strictEqual((await rig.call('GET', '/api/v1/services/pages/github')).body.running, commit);
    assert.strictEqual((await rig.call('DELETE', '/api/v1/services/pages')).status, 200);
    assert.deepStrictEqual(JSON.parse(fs.readFileSync(path.join(rig.dir, 'state', 'commits.json'), 'utf8')), {});
});

test('a repository let go is asked no more, and its token stays in Secrets', async function (t) {
    const world = await world_start(t, {connected: true});
    const {rig, github} = world;
    github.push('you/notes', {title: 'First', files: version('v2')});
    assert.strictEqual((await rig.call('DELETE', '/api/v1/services/notes/github')).status, 200);
    assert.deepStrictEqual([Object.hasOwn(entry_of(world), 'github'), (await service_of(world)).github], [false, null]);
    assert.strictEqual((await rig.call('GET', '/api/v1/services/notes/github')).status, 404);
    assert.deepStrictEqual([(await update(world)).status, github.asks], [409, []]);
    assert.deepStrictEqual((await rig.call('GET', '/api/v1/secrets')).body.global.map(v => v.name), ['github-you.notes']);
    assert.strictEqual((await rig.call('PUT', '/api/v1/services/notes/github', {address: ADDRESS})).status, 200, 'and is used again');
    assert.strictEqual((await rig.call('POST', '/api/v1/services/notes/github')).status, 405);
    assert.strictEqual((await rig.call('GET', '/api/v1/services/none/github')).status, 404);
});

test('a docker service kept as a folder takes its compose file from the repository', async function (t) {
    const world = await world_start(t);
    const {rig, github} = world;
    const folder = path.join(path.dirname(world.folder), 'blog');
    version_write(folder, {'compose.yaml': compose_of('demo/blog:1'), 'data/notes.txt': 'hers'});
    const service = {name: 'blog', type: 'docker', remote: 'laptop', cwd: folder, github: 'you/blog', publish: {host: 'blog.localhost', port: 8080}};
    assert.strictEqual((await rig.call('POST', '/api/v1/services', {service})).status, 200);
    github.repository_add('you/blog');
    const commit = github.push('you/blog', {title: 'The next image', files: {'compose.yaml': compose_of('demo/blog:2')}});
    const taken = await rig.call('PUT', '/api/v1/apps/blog/github', {address: 'you/blog'});
    assert.deepStrictEqual([taken.status, taken.body.commit.commit], [200, commit], JSON.stringify(taken.body));
    assert.deepStrictEqual([fs.readFileSync(path.join(folder, 'compose.yaml'), 'utf8'), fs.readFileSync(path.join(folder, 'data', 'notes.txt'), 'utf8')], [compose_of('demo/blog:2'), 'hers']);
    assert.deepStrictEqual(github.asks.map(v => v[1]), [null, null], 'a public repository is asked with no token');
});

test('an app of files is taken from a private repository with a token, kept once GitHub has answered it', async function (t) {
    const world = await world_start(t);
    const {rig, github} = world;
    github.push('you/notes', {title: 'Games', files: {'index.html': '<title>Games 1</title>'}});
    async function put(token) {
        const {status, body} = await rig.call('PUT', '/api/v1/apps/games/github', {address: ADDRESS, token});
        return [status, body.made, body.error];
    }
    assert.deepStrictEqual(await put(), [404, undefined, 'GitHub has no public repository you/notes: a private one needs a token']);
    assert.deepStrictEqual(await put('github_pat_gone'), [400, undefined, 'GitHub does not take the token for you/notes: it expired, was taken back, or was not copied whole']);
    assert.deepStrictEqual((await rig.call('GET', '/api/v1/secrets')).body.global, []);
    assert.deepStrictEqual(await put(GITHUB_TOKEN), [201, true, undefined]);
    assert.strictEqual((await rig.visit('games.localhost', '/')).body, '<title>Games 1</title>');

    github.push('you/notes', {title: 'More games', files: {'index.html': '<title>Games 2</title>'}});
    const said = (await rig.call('GET', '/api/v1/services/games/github')).body;
    assert.deepStrictEqual([said.state, said.newer, said.last.title], ['newer', 1, 'More games']);
    assert.deepStrictEqual(await put(), [200, false, undefined], 'the token kept is used');
    assert.strictEqual((await rig.visit('games.localhost', '/')).body, '<title>Games 2</title>');
    assert.strictEqual((await rig.call('GET', '/api/v1/services/games/github')).body.state, 'same');
});

// An address does not say where the name of the branch ends and the folder begins
test('a branch with a slash in its name is found, and a folder in it', async function (t) {
    const github = await github_stand(t);
    github.repository_add('you/site');
    github.push('you/site', {title: 'One', files: {'index.html': '1'}});
    const maps = github.push('you/site', {branch: 'new/columns', title: 'Two', files: {'index.html': '1', 'maps/index.html': '2'}});
    const top = github.push('you/site', {branch: 'new/columns', title: 'Three', files: {'index.html': '3', 'maps/index.html': '2'}});
    async function last_of(address) {
        const {commit, folder} = await github_commit_last(github_address_parse(address), null, new AbortController().signal);
        return [commit, folder];
    }
    assert.deepStrictEqual(await last_of('https://github.com/you/site/tree/new/columns'), [top, '']);
    assert.deepStrictEqual(await last_of('https://github.com/you/site/tree/new/columns/maps'), [maps, 'maps']);
});

// GitHub tells no names apart by their case, and an address is typed in any
test('one repository has one token in Secrets, however its name was typed', function () {
    assert.strictEqual(github_token_name(github_address_parse('https://github.com/You/Notes')), 'github-you.notes');
    assert.strictEqual(github_token_name(github_address_parse('https://github.com/you/notes/tree/main/Lab')), 'github-you.notes');
});

test('what GitHub refuses is said in words that help, and nothing is saved', async function (t) {
    const world = await world_start(t);
    const {rig, github} = world;
    github.repository_add('you/other', 'github_pat_other');
    github.repository_add('you/empty');
    github.repository_add('you/site');
    github.push('you/site', {title: 'One', files: {'index.html': 'x'}});
    github.push('you/notes', {title: 'First', files: version('v2')});
    const answers = [];
    for (const [address, token] of [['you/notes'], ['you/notes', 'github_pat_gone'], ['you/notes', 'github_pat_other'], ['you/none'], ['you/empty'], ['https://github.com/you/site/tree/dev'], ['https://gitlab.com/you/notes'], ['you/notes', 'github_pat_ä'], ['you/notes', 'two words']]) {
        const answer = await rig.call('PUT', '/api/v1/services/notes/github', {address, token});
        answers.push([address, answer.status, answer.body.error]);
    }
    const odd = 'the token has a space or a character in it that no token of GitHub\'s has: copy it again, and nothing beside it';
    assert.deepStrictEqual(answers, [
        ['you/notes', 404, 'GitHub has no public repository you/notes: a private one needs a token'],
        ['you/notes', 400, 'GitHub does not take the token for you/notes: it expired, was taken back, or was not copied whole'],
        ['you/notes', 404, 'GitHub has no repository you/notes that this token may read: check the name, and that the token has this repository, with Contents: Read-only'],
        ['you/none', 404, 'GitHub has no public repository you/none: a private one needs a token'],
        ['you/empty', 409, 'you/empty is empty: it has no commit yet'],
        ['https://github.com/you/site/tree/dev', 404, 'you/site has no branch dev'],
        ['https://gitlab.com/you/notes', 400, 'the address of a repository on GitHub is required: https://github.com/you/games, or of a folder in it'],
        ['you/notes', 400, odd],
        ['you/notes', 400, odd],
    ]);
    assert.strictEqual(entry_of(world).github, undefined);
    assert.deepStrictEqual((await rig.call('GET', '/api/v1/secrets')).body.global, []);

    // A service that takes no new version at all
    const image = {name: 'blog', type: 'docker', remote: 'laptop', image: 'demo/blog:1', publish: {host: 'blog.localhost', port: 8080}};
    assert.strictEqual((await rig.call('POST', '/api/v1/services', {service: image})).status, 200);
    const refused = await rig.call('PUT', '/api/v1/services/blog/github', {address: 'you/site'});
    assert.deepStrictEqual([refused.status, refused.body.error], [400, 'blog is taken from no repository: an app folder is, a docker service kept as a folder, or an app of files that serviceman keeps']);
    for (const [method, address] of [['GET', '/api/v1/services/notes/github'], ['PUT', '/api/v1/services/notes/github'], ['DELETE', '/api/v1/services/notes/github'], ['PUT', '/api/v1/apps/notes/github']]) {
        assert.strictEqual(control_route_right(method, address), null, `${method} ${address}: the owner's alone, no token's`);
    }
});

test('the news of a repository say how the two commits stand, and why GitHub does not say', async function (t) {
    const github = await github_stand(t);
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'serviceman-news-'));
    t.after(() => fs.rmSync(dir, {recursive: true, force: true}));
    const service = {name: 'notes', github: 'https://github.com/you/site'};
    const app = {state_dir: dir, service_by_name: {notes: service}};
    github.repository_add('you/site');
    const one = github.push('you/site', {title: 'One', files: {'index.html': '1'}});
    const two = github.push('you/site', {title: 'Two', files: {'index.html': '2'}});
    const side = github.push('you/site', {branch: 'side', title: 'Three', files: {'index.html': '3'}});
    async function said(running) {
        service_commits.put(app, 'notes', running);
        const {state, newer, trouble} = await service_github_news(app, service, new AbortController().signal);
        return [state, newer, trouble];
    }
    assert.deepStrictEqual(await said(two), ['same', 0, null]);
    assert.deepStrictEqual(await said(one), ['newer', 1, null]);
    assert.deepStrictEqual(await said(side), ['older', 0, null], 'what runs was never merged');
    const four = github.push('you/site', {title: 'Four', files: {'index.html': '4'}});
    assert.deepStrictEqual(await said(side), ['apart', 1, null]);
    assert.deepStrictEqual(await said('0'.repeat(40)), ['absent', null, null], 'made on a computer and not pushed');
    assert.deepStrictEqual(await said(null), ['unknown', null, null]);

    // In a folder: a commit beside it changes nothing there, one on another branch does
    service.github = 'https://github.com/you/site/tree/main/maps';
    github.push('you/site', {title: 'Maps', files: {'maps/index.html': '1'}});
    const beside = github.push('you/site', {title: 'The top', files: {'maps/index.html': '1', 'index.html': '5'}});
    const unmerged = github.push('you/site', {branch: 'more', title: 'More maps', files: {'maps/index.html': '2'}});
    assert.deepStrictEqual(await said(beside), ['same', 0, null]);
    assert.deepStrictEqual(await said(unmerged), ['older', 0, null]);
    service.github = 'https://github.com/you/site';

    // GitHub that does not say: too many questions, away, a page in place of an answer
    const reset = Math.floor(Date.now()/1000) + 24*60 - 5;
    const table = [
        [{status: 403, headers: {'x-ratelimit-remaining': '0', 'x-ratelimit-reset': String(reset)}}, 'GitHub answers no more questions from here for 24 minutes: without a token it takes 60 an hour', true],
        [{status: 429, headers: {'retry-after': '30'}}, 'GitHub answers no more questions from here for a minute: without a token it takes 60 an hour', true],
        [{status: 503, body: '<!doctype html><title>Unicorn!</title>'}, 'GitHub answered 503 for you/site: try again in a while', false],
        [{status: 200, body: '<!doctype html><title>Sign in to the hotel</title>'}, 'GitHub answered 200 for you/site: try again in a while', false],
        [null, 'GitHub could not be reached: other side closed', false],
    ];
    for (const [given, words, token] of table) {
        github.answer = function (req, res) {
            if (given === null) {
                req.socket.destroy();
                return;
            }
            res.writeHead(given.status, given.headers);
            res.end(given.body || '{"message": "API rate limit exceeded"}');
        };
        service_commits.put(app, 'notes', four);
        const answer = await service_github_news(app, service, new AbortController().signal);
        assert.deepStrictEqual([answer.last, answer.running, answer.state, answer.trouble], [null, four, 'unknown', {said: words, token}]);
    }
});

test('an app folder and a docker folder name a repository in the config, what takes no version does not', function () {
    function github_of(more) {
        const entry = Object.assign({name: 'notes', publish: {host: 'notes.test', port: 3000}, github: 'you/notes'}, more);
        return config_from_json({remotes: [{name: 'laptop', token: TOKEN}], services: [entry]}, '/srv').services[0].github;
    }
    const folder = {type: 'shell', remote: 'laptop', command: 'bin/run', cwd: '/srv/notes'};
    assert.strictEqual(github_of(folder), ADDRESS);
    assert.strictEqual(github_of({type: 'docker', remote: 'laptop', cwd: '/srv/notes'}), ADDRESS);
    assert.strictEqual(github_of(Object.assign({}, folder, {github: undefined})), null);
    assert.deepStrictEqual([github_of(Object.assign({}, folder, {command: 'node server.js'})), github_of({type: 'docker', remote: 'laptop', image: 'demo/blog:1'})], [undefined, undefined]);
    assert.throws(() => github_of(Object.assign({}, folder, {github: 'gitlab.com/you/notes'})), /^Error: services\[0\]\.github: a repository on GitHub, like /);
});

// serviceman with a laptop, and v1 of an app folder there, set up and running: data/notes.txt says
// "hers". GitHub has a private repository for it, you/notes, with nothing in it yet.
//
//     options.connected   it is named in the app's entry, and its token kept
async function world_start(t, options)
{
    const github = await github_stand(t);
    github.repository_add('you/notes', GITHUB_TOKEN);
    const rig = await story_rig(t, {
        listen: {host: '127.0.0.1', port: 0},
        control: {host: 'serviceman.localhost', port: 0},
        remotes: [{name: 'laptop', token: TOKEN}],
        services: [],
    });
    const machine = rig.machine_start({token: TOKEN});
    await rig.until(async () => (await rig.call('GET', '/api/v1/status')).body.remotes[0].phase === 'online', 'the laptop dials in');
    const folder = path.join(machine.dir, 'services', 'notes');
    version_write(folder, version('v1', {'data/notes.txt': 'hers', 'configured.txt': 'configured\n'}));
    const service = {name: 'notes', type: 'shell', remote: 'laptop', cwd: folder, command: 'bin/run', lifecycle: {install: SETUP_LINE}, publish: {host: 'notes.localhost', port: await free_port()}};
    if ((options !== undefined) && options.connected) {
        service.github = ADDRESS;
        assert.strictEqual((await rig.call('POST', '/api/v1/secrets', {name: 'github-you.notes', value: GITHUB_TOKEN})).status, 200);
    }
    assert.strictEqual((await rig.call('POST', '/api/v1/services', {service})).status, 200);
    const out = {rig, github, folder};
    await visit(out);
    return out;
}

// The files of one version of the app, {path: text}: set up it says so, and it answers with its
// name and with what data/ holds; `files` in place of its own
function version(name, files)
{
    return Object.assign({
        'bin/configure': '#!/bin/sh\necho configured > configured.txt\n',
        'bin/run': `#!/bin/sh\nexec ${process.execPath} server.js\n`,
        'server.js': `
            const fs = require('fs');
            require('http').createServer(function (req, res) {
                const configured = fs.existsSync('configured.txt') ? 'configured' : 'not configured';
                const data = fs.existsSync('data/notes.txt') ? fs.readFileSync('data/notes.txt', 'utf8') : 'none';
                res.end((req.url === '/pid') ? String(process.pid) : '${name} ' + configured + ', data: ' + data);
            }).listen(Number(process.env.PORT), '127.0.0.1');
        `,
    }, files);
}

function compose_of(image)
{
    return `services:\n  web:\n    image: ${image}\n    ports:\n      - "127.0.0.1::8080"\n    volumes:\n      - ./data:/data\n`;
}

function version_write(folder, files)
{
    for (const [name, text] of Object.entries(files)) {
        fs.mkdirSync(path.dirname(path.join(folder, name)), {recursive: true});
        fs.writeFileSync(path.join(folder, name), text, {mode: name.startsWith('bin/') ? 0o755 : 0o644});
    }
}

function update({rig})
{
    return rig.call('PUT', '/api/v1/apps/notes/github', {address: ADDRESS});
}

async function news({rig})
{
    const answer = await rig.call('GET', '/api/v1/services/notes/github');
    assert.strictEqual(answer.status, 200, JSON.stringify(answer.body));
    return answer.body;
}

async function visit({rig}, at)
{
    return (await rig.visit('notes.localhost', (at === undefined) ? '/' : at)).body;
}

async function service_of({rig})
{
    return (await rig.call('GET', '/api/v1/status')).body.services.find(v => v.name === 'notes');
}

function entry_of({rig})
{
    return JSON.parse(fs.readFileSync(rig.config_path, 'utf8')).services.find(v => v.name === 'notes');
}
