const assert = require('assert');
const component_drive = require('../component_drive');
const http = require('http');
const path = require('path');
const story_rig = require('./story_rig');
const zip_bytes = require('../fixtures/zip_bytes');
const {describe, it} = require('node:test');

const FAKE_GITHUB = path.join(__dirname, '..', 'fake_github.js');
const PUBLIC = path.join(__dirname, '..', '..', 'src', 'main', 'public');

// See github_repository_of_games_is_an_app_by_its_address.md.
describe('GitHub repository of games is an app by its address | stories', function () {

    it('is made from the address alone, opens on a list of the games, and has the new one after Update', async function (t) {
        const app_github_add = (await import(path.join(PUBLIC, 'app_github_add.js'))).default;
        const services_pane = (await import(path.join(PUBLIC, 'services_pane.js'))).default;
        const games = ['snake', 'tetris'];
        await github_start(t, '/you/games/archive/HEAD.zip', games);
        const rig = await story_rig(t, {
            listen: {host: '127.0.0.1', port: 0},
            control: {host: 'serviceman.localhost', port: 0},
            services: [],
        });
        page_calls_to(t, rig);

        // From GitHub: the address pasted, Enter, Enter
        const form = component_drive(app_github_add, {names: [], suffix: 'localhost'});
        form.address = 'https://github.com/you/games';
        form.go_on();
        assert.deepStrictEqual([form.steps[form.step].key, form.name], ['name', 'games']);
        await form.make();
        assert.deepStrictEqual([form.note, form.emitted.map(v => [v[0], v[1].address])], ['', [['made', `http://games.localhost:${rig.port}/`]]]);

        // Her games, and one of them opened from the list
        const list = await rig.visit('games.localhost', '/');
        assert.deepStrictEqual(links_of(list.body), ['snake/index.html', 'tetris/index.html']);
        const game = await rig.visit('games.localhost', '/snake/index.html');
        assert.deepStrictEqual([game.status, game.body], [200, '<title>snake</title><script src="game.js"></script>']);
        assert.strictEqual((await rig.visit('games.localhost', '/snake/game.js')).body, 'play("snake");');

        // A week later: one more is pushed, and Update is pressed on the app's card
        games.push('worm');
        assert.strictEqual(links_of((await rig.visit('games.localhost', '/')).body).length, 2, 'nothing is taken unasked');
        const status = (await rig.call('GET', '/api/v1/status')).body;
        const app = status.services.find(v => v.name === 'games');
        const pane = component_drive(services_pane, {state: status});
        await pane.github_update(app);
        assert.deepStrictEqual(pane.updates.get('games'), {busy: false, said: 'updated', error: ''});
        assert.deepStrictEqual(links_of((await rig.visit('games.localhost', '/')).body), ['snake/index.html', 'tetris/index.html', 'worm/index.html']);
    });

});

// GitHub with one repository of games, its zip at `at`; the serviceman started after it asks it
async function github_start(t, at, games)
{
    const server = http.createServer(function (req, res) {
        res.writeHead((req.url === at) ? 200 : 404);
        res.end((req.url === at) ? repository_zip(games) : 'Not Found');
    });
    await new Promise(v => server.listen(0, '127.0.0.1', v));
    process.env.FAKE_GITHUB_URL = `http://127.0.0.1:${server.address().port}`;
    process.env.NODE_OPTIONS = `--require=${FAKE_GITHUB}`;
    t.after(function () {
        delete process.env.FAKE_GITHUB_URL;
        delete process.env.NODE_OPTIONS;
        server.close();
        server.closeAllConnections();
    });
}

// The zip GitHub makes of it: all in one folder, named after the repository and its commit
function repository_zip(games)
{
    const top = 'games-0123456789abcdef';
    const files = [{name: `${top}/README.md`, bytes: Buffer.from('# Games')}];
    for (const game of games) {
        files.push({name: `${top}/${game}/index.html`, bytes: Buffer.from(`<title>${game}</title><script src="game.js"></script>`)});
        files.push({name: `${top}/${game}/game.js`, bytes: Buffer.from(`play("${game}");`)});
    }
    return zip_bytes(files);
}

// What the page asks of its own address goes to the story's serviceman
function page_calls_to(t, rig)
{
    t.mock.method(globalThis, 'fetch', async function (url, options) {
        const answer = await rig.call(options.method, url, JSON.parse(options.body));
        return new Response(JSON.stringify(answer.body), {status: answer.status});
    });
}

function links_of(page)
{
    return Array.from(page.matchAll(/<li><a href="([^"]+)"/g), v => v[1]);
}
