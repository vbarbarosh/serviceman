const assert = require('assert');
const component_drive = require('../component_drive');
const component_from_file = require('../component_from_file');
const crypto = require('crypto');
const fetch_host = require('../fetch_host');
const free_port = require('../free_port');
const fs = require('fs');
const github_stand = require('../github_stand');
const path = require('path');
const story_rig = require('./story_rig');
const {describe, it} = require('node:test');

const GITHUB_TOKEN = 'github_pat_11ABCDEFG0scores';
// When her commits were made
const AT = '2020-01-02T10:00:00Z';

// See app_takes_its_next_version_from_a_private_repository_with_a_press.md.
describe('App takes its next version from a private repository with a press | stories', function () {

    it('says what is newer, takes it when it is told to, keeps the scores, and outlives a commit that does not build', async function (t) {
        const github = await github_stand(t);
        github.repository_add('you/scores', GITHUB_TOKEN);
        github.push('you/scores', {title: 'A table of the season', at: AT, files: version('season')});
        const {rig, machine} = await scores_start(t);

        // Until now: the two lines by hand
        const zip = await fetch(`${process.env.FAKE_GITHUB_URL}/repos/you/scores/zipball/main`, {headers: {authorization: `Bearer ${GITHUB_TOKEN}`}});
        const sent = await fetch_host({port: rig.control_port, host: 'serviceman.localhost', method: 'PUT', path: '/api/v1/services/scores/zip', body: Buffer.from(await zip.arrayBuffer())});
        assert.strictEqual(sent.status, 200, sent.body);
        assert.strictEqual(await scores(rig), 'season: Ann 3, Dan 2');

        // New version, from GitHub… opens the card in Settings; Save
        page_calls_to(t, rig);
        const page = await page_open(rig);
        assert.deepStrictEqual([page.takes_github, page.github_at], [true, '']);
        const card = component_drive(await component_from_file('service_github_card.js', 'service_github_card'), {view: page.view, asked: true});
        Object.assign(card, {address: 'https://github.com/you/scores', token: GITHUB_TOKEN});
        assert.deepStrictEqual(card.change.changes, ['repository none → you/scores', 'token for GitHub changed']);
        assert.strictEqual(await card.change.save('scores'), '');
        assert.deepStrictEqual(card.emitted, [['saved', '']]);
        const github_said = component_drive(await component_from_file('service_github.js', 'service_github'), {view: page.view, remotes: [], shown: true});
        await page_refresh(rig, page, github_said);
        Object.assign(card, {view: page.view, news: github_said.news});
        assert.deepStrictEqual([page.github_at, github_said.note, card.says], ['github.com/you/scores', null, 'the last commit there: A table of the season, committed on 2 Jan 2020']);

        // Two commits are pushed: said, and nothing changes for the club
        github.push('you/scores', {title: 'Half of the draws', at: AT, files: version('draws, half')});
        github.push('you/scores', {title: 'Draws count too', at: AT, files: version('draws')});
        await page_refresh(rig, page, github_said);
        assert.deepStrictEqual([github_said.note.title, github_said.note.label], ['2 newer commits on GitHub', 'Update']);
        assert.match(github_said.note.text, /^The last one: Draws count too, committed on 2 Jan 2020 to you\/scores$/);
        assert.strictEqual(await scores(rig), 'season: Ann 3, Dan 2');

        // Update
        await github_said.act(github_said.note.action);
        assert.match(github_said.note.title, /^Updated at \d\d:\d\d$/);
        assert.strictEqual(await scores(rig), 'draws: Ann 3, Dan 2');

        // One that does not build
        github.push('you/scores', {title: 'Colours', at: AT, files: version('colours', {'bin/build': '#!/bin/sh\necho "drawing the colours"\necho "colours.css: no such file" >&2\nexit 1\n'})});
        await page_refresh(rig, page, github_said);
        await github_said.act(github_said.note.action);
        assert.match(github_said.note.title, /^Not updated at \d\d:\d\d: Colours$/);
        assert.deepStrictEqual(github_said.note.lines.slice(-2), ['drawing the colours', 'colours.css: no such file']);
        assert.strictEqual(await scores(rig), 'draws: Ann 3, Dan 2');

        // The fix
        github.push('you/scores', {title: 'Colours, with their file', at: AT, files: version('colours')});
        await page_refresh(rig, page, github_said);
        assert.strictEqual(github_said.note.title, '2 newer commits on GitHub');
        await github_said.act(github_said.note.action);
        assert.strictEqual(await scores(rig), 'colours: Ann 3, Dan 2');

        // Where the token is not
        const answers = await Promise.all(['/api/v1/status', '/api/v1/config', '/api/v1/secrets', '/api/v1/services/scores/github'].map(v => rig.call('GET', v)));
        assert.strictEqual(answers.some(v => JSON.stringify(v.body).includes(GITHUB_TOKEN)), false, 'no answer has it');
        assert.strictEqual(rig.lines.some(v => v.includes(GITHUB_TOKEN)), false, 'no line of the log has it');
        assert.deepStrictEqual(files_with(machine.dir, GITHUB_TOKEN).concat(files_with(rig.config_path, GITHUB_TOKEN)), [], 'neither has her VPS, nor the config');
    });

});

// Her app on vps1: a folder made by hand, with the scores in its data/
async function scores_start(t)
{
    const token = crypto.randomBytes(16).toString('hex');
    const rig = await story_rig(t, {
        listen: {host: '127.0.0.1', port: 0},
        control: {host: 'serviceman.localhost', port: 0},
        remotes: [{name: 'vps1', token}],
        services: [],
    });
    const machine = rig.machine_start({token});
    await rig.until(async () => (await rig.call('GET', '/api/v1/status')).body.remotes[0].phase === 'online', 'vps1 dials in');
    const folder = path.join(machine.dir, 'services', 'scores');
    for (const [name, text] of Object.entries(version('first', {'data/scores.txt': 'Ann 3, Dan 2'}))) {
        fs.mkdirSync(path.dirname(path.join(folder, name)), {recursive: true});
        fs.writeFileSync(path.join(folder, name), text, {mode: 0o755});
    }
    const service = {name: 'scores', type: 'shell', remote: 'vps1', cwd: folder, command: 'bin/run', lifecycle: {install: 'bin/build'}, publish: {host: 'scores.localhost', port: await free_port()}};
    const added = await rig.call('POST', '/api/v1/services', {service});
    assert.strictEqual(added.status, 200, JSON.stringify(added.body));
    return {rig, machine};
}

// The files of one version: bin/build writes the page's title, which the program answers with
// beside the scores
function version(title, files)
{
    return Object.assign({
        'bin/build': `#!/bin/sh\necho "${title}" > title.txt\n`,
        'bin/run': `#!/bin/sh\nexec ${process.execPath} scores.js\n`,
        'scores.js': `
            const fs = require('fs');
            require('http').createServer(function (req, res) {
                res.end(fs.readFileSync('title.txt', 'utf8').trim() + ': ' + fs.readFileSync('data/scores.txt', 'utf8'));
            }).listen(Number(process.env.PORT), '127.0.0.1');
        `,
    }, files);
}

async function scores(rig)
{
    return (await rig.visit('scores.localhost', '/')).body;
}

// The app's page, as it is opened
async function page_open(rig)
{
    return component_drive(await component_from_file('serviceman.js', 'service_page'), {view: await view_of(rig), remotes: []});
}

// What the open page does each minute: how the app stands, and what GitHub has
async function page_refresh(rig, page, github_said)
{
    const view = await view_of(rig);
    Object.assign(page, {view});
    Object.assign(github_said, {view});
    await github_said.news_read();
}

async function view_of(rig)
{
    return (await rig.call('GET', '/api/v1/status')).body.services.find(v => v.name === 'scores');
}

// What the page asks of its own address goes to the story's serviceman
function page_calls_to(t, rig)
{
    t.mock.method(globalThis, 'fetch', async function (url, options) {
        const answer = await rig.call(options.method, url, (options.body === undefined) ? undefined : JSON.parse(options.body));
        return Response.json(answer.body, {status: answer.status});
    });
}

// The files at a path, or under it, that hold a text
function files_with(at, text)
{
    const files = fs.statSync(at).isDirectory() ? fs.readdirSync(at, {recursive: true, withFileTypes: true}).filter(v => v.isFile()).map(v => path.join(v.parentPath, v.name)) : [at];
    return files.filter(v => fs.readFileSync(v).includes(text));
}
