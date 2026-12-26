const assert = require('assert');
const crypto = require('crypto');
const free_port = require('../free_port');
const fs = require('fs');
const path = require('path');
const story_rig = require('./story_rig');
const {describe, it} = require('node:test');

const SERVICE_PORT_USE = path.join(__dirname, '..', '..', 'src', 'main', 'public', 'service_port_use.js');
// The app: the port is its own business, whatever the PORT it was started with says
const RECIPES_JS = `const http = require('http');
http.createServer((req, res) => res.end('pancakes\\n')).listen(Number(process.argv[2]), '127.0.0.1');
`;

// See program_told_the_wrong_port_says_the_right_one_and_a_press_takes_it.md.
describe('Program told the wrong port says the right one and a press takes it | stories', function () {

    it('says where it listens while it starts, and answers once that port is taken', async function (t) {
        const token = crypto.randomBytes(16).toString('hex');
        const rig = await story_rig(t, {
            listen: {host: '127.0.0.1', port: 0},
            control: {host: 'serviceman.localhost', port: 0},
            remotes: [{name: 'laptop', token}],
            services: [],
        });
        rig.machine_start({token});
        await rig.until(async () => (await status_of(rig, 'laptop', 'remotes')).phase === 'online', 'laptop dials in');
        const folder = path.join(rig.dir, 'recipes');
        fs.mkdirSync(folder);
        fs.writeFileSync(path.join(folder, 'recipes.js'), RECIPES_JS);

        // 8082 and 8099 in the story; two ports free on the computer the test runs on here
        const told = await free_port();
        const port = await free_port();
        const entry = {name: 'recipes', type: 'shell', remote: 'laptop', command: `exec node recipes.js ${port}`, cwd: folder, publish: {host: 'recipes.localhost', port: told}, policy: {stop_after_idle: '1h'}};
        assert.strictEqual((await rig.call('POST', '/api/v1/services', {service: entry})).status, 200);

        assert.strictEqual((await rig.call('POST', '/api/v1/services/recipes/start')).status, 202);
        await rig.until(async () => (await status_of(rig, 'recipes')).instances[0].listens !== null, 'its page says where it listens');
        const view = await status_of(rig, 'recipes');
        assert.strictEqual(view.phase, 'starting', 'long before the start gives up');
        assert.deepStrictEqual(view.instances[0].listens, {text: `it listens on ${port}, not on ${told}`, ports: [port]});

        // The button, its requests sent as the page sends them
        const before = globalThis.fetch;
        t.after(function () {
            globalThis.fetch = before;
        });
        globalThis.fetch = async function (address, options) {
            const answer = await rig.call(options.method, address, (options.body === undefined) ? undefined : JSON.parse(options.body));
            return new Response(JSON.stringify(answer.body), {status: answer.status});
        };
        const {default: service_port_use} = await import(SERVICE_PORT_USE);
        await service_port_use(view, port);
        await rig.until(async () => (await status_of(rig, 'recipes')).phase === 'running', 'it comes up');
        assert.strictEqual((await rig.visit('recipes.localhost', '/')).body, 'pancakes\n');
        const saved = JSON.parse(fs.readFileSync(rig.config_path, 'utf8')).services[0];
        assert.deepStrictEqual(saved, Object.assign({}, entry, {publish: {host: 'recipes.localhost', port}}));
    });

});

// One service or machine as the page's Status reads it
async function status_of(rig, name, list)
{
    const status = (await rig.call('GET', '/api/v1/status')).body;
    return status[(list === undefined) ? 'services' : list].find(v => v.name === name);
}
