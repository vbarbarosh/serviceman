const assert = require('assert');
const crypto = require('crypto');
const fetch_host = require('../fetch_host');
const free_port = require('../free_port');
const story_rig = require('./story_rig');
const zip_bytes = require('../fixtures/zip_bytes');
const {describe, it} = require('node:test');

// See new_app_of_an_agent_is_on_the_laptops_board_by_itself.md.
describe('New app of an agent is on the laptop\'s board by itself | stories', function () {

    it('goes last on the board that has the app it was sent beside, and stays off once it is taken off', async function (t) {
        const tokens = {laptop: crypto.randomBytes(16).toString('hex'), vps1: crypto.randomBytes(16).toString('hex')};
        const rig = await story_rig(t, {
            listen: {host: '127.0.0.1', port: 0},
            control: {host: 'serviceman.localhost', port: 0},
            remotes: ['laptop', 'vps1'].map(v => ({name: v, token: tokens[v]})),
            services: [],
        });
        rig.machine_start({token: tokens.laptop, env: {SERVICEMAN_PEER_PORT: '0'}});
        rig.machine_start({token: tokens.vps1, env: {SERVICEMAN_PEER_HOST: '127.0.0.1', SERVICEMAN_PEER_PORT: String(await free_port())}});
        await rig.until(async () => (await rig.call('GET', '/api/v1/status')).body.remotes.every(v => v.phase === 'online'), 'both dial in');

        // His diary, and the board he put together on the page
        assert.strictEqual((await zip_sent(rig, fetch_host.OWNER_TOKEN, 'diary', 'Dear diary', '')).status, 201);
        const port = await free_port();
        const board = {name: 'apps', machines: ['laptop'], apps: ['diary'], port};
        assert.strictEqual((await rig.call('PUT', '/api/v1/boards', {boards: [board]})).status, 200);
        const {token} = (await rig.call('POST', '/api/v1/tokens', {label: 'the coding agent', remotes: ['vps1'], rights: ['apps', 'app_folders'], apps_own: true})).body;

        // The agent's line, and the laptop's browser at once after it
        const plants = await zip_sent(rig, token, 'plants', 'Plants', '&beside=diary');
        assert.deepStrictEqual([plants.status, plants.body.boards], [201, ['apps']], JSON.stringify(plants.body));
        assert.deepStrictEqual(await laptop_opens(port, 'plants'), [200, 'Plants']);
        assert.deepStrictEqual(await cards(port), ['diary', 'plants']);

        const recipes = await zip_sent(rig, token, 'recipes', 'Recipes', '');
        assert.deepStrictEqual([recipes.status, recipes.body.boards], [201, []], JSON.stringify(recipes.body));
        assert.strictEqual((await laptop_opens(port, 'recipes'))[0], 404);
        assert.deepStrictEqual(await cards(port), ['diary', 'plants']);

        // Paul takes it off, and the next version leaves it so
        assert.strictEqual((await rig.call('PUT', '/api/v1/boards', {boards: [board]})).status, 200);
        const next = await zip_sent(rig, token, 'plants', 'Plants to water', '&beside=diary');
        assert.deepStrictEqual([next.status, next.body.boards], [200, []], JSON.stringify(next.body));
        assert.strictEqual((await rig.visit('plants.localhost', '/')).body, 'Plants to water');
        assert.strictEqual((await laptop_opens(port, 'plants'))[0], 404);
        assert.deepStrictEqual(await cards(port), ['diary']);

        // The boards are his, as they were
        const asked = await fetch_host({port: rig.control_port, host: 'serviceman.localhost', path: '/api/v1/boards', token});
        assert.strictEqual(asked.status, 403);
        assert.deepStrictEqual((await rig.call('GET', '/api/v1/boards')).body.boards, [board]);
    });

});

// The agent's line, curl -T <name>.zip, `more` of its address after the machine and the image
async function zip_sent(rig, token, name, said, more)
{
    const program = `#!/usr/bin/env node\nrequire('http').createServer((req, res) => res.end(${JSON.stringify(said)})).listen(Number(process.env.PORT), '0.0.0.0');\n`;
    const answer = await fetch_host({
        port: rig.control_port,
        host: 'serviceman.localhost',
        method: 'PUT',
        path: `/api/v1/apps/${name}/folder?remote=vps1&image=node:26-alpine${more}`,
        token,
        body: zip_bytes([{name: 'bin/run', bytes: Buffer.from(program), mode: 0o755}]),
    });
    return {status: answer.status, body: JSON.parse(answer.body)};
}

// What a browser on the laptop gets at a name of the board's port: [200, 'Plants']
async function laptop_opens(port, name)
{
    const answer = await fetch_host({port, host: `${name}.localhost:${port}`, token: null});
    return [answer.status, answer.body];
}

// The apps on the board's page, in its order
async function cards(port)
{
    const [status, page] = await laptop_opens(port, 'apps');
    assert.strictEqual(status, 200);
    return Array.from(new Set(Array.from(page.matchAll(/href="\/\/([a-z-]+)\.localhost:/g), v => v[1])));
}
