const assert = require('assert');
const component_drive = require('../component_drive');
const crypto = require('crypto');
const fetch_host = require('../fetch_host');
const path = require('path');
const story_rig = require('./story_rig');
const zip_bytes = require('../fixtures/zip_bytes');
const {describe, it} = require('node:test');

const PUBLIC = path.join(__dirname, '..', '..', 'src', 'main', 'public');

// See agent_is_given_one_machine_for_its_apps_with_one_press.md.
describe('Agent is given one machine for its apps with one press | stories', function () {

    it('puts up, updates and removes its own app there, and what is beside Create on the page is what serviceman lets through', async function (t) {
        const machine_token = crypto.randomBytes(16).toString('hex');
        const rig = await story_rig(t, {
            listen: {host: '127.0.0.1', port: 0},
            control: {host: 'serviceman.localhost', port: 0},
            remotes: [{name: 'laptop', token: crypto.randomBytes(16).toString('hex')}, {name: 'vps1', token: machine_token}],
            services: [],
        });
        rig.machine_start({token: machine_token});
        await rig.until(async () => (await rig.call('GET', '/api/v1/status')).body.remotes[1].phase === 'online', 'vps1 dials in');
        assert.strictEqual((await app_sent(rig, fetch_host.OWNER_TOKEN, 'diary', 'vps1', 'Dear diary')).status, 201, 'an app of his own');

        // Create, and what stands beside it
        const agent = await token_make(rig, 'Create', 'It puts up its own apps, updates and removes them. Yours it cannot touch.');
        assert.strictEqual((await app_sent(rig, agent, 'plants', 'vps1', 'Plants')).status, 201);
        assert.strictEqual((await rig.visit('plants.localhost', '/')).body, 'Plants');
        assert.strictEqual((await app_sent(rig, agent, 'plants', 'vps1', 'Plants to water')).status, 200);
        assert.strictEqual((await rig.visit('plants.localhost', '/')).body, 'Plants to water');
        assert.deepStrictEqual(await apps_listed(rig, agent), [['plants', `http://plants.localhost:${rig.port}/`]]);
        assert.strictEqual((await asked(rig, agent, 'DELETE', '/api/v1/apps/plants')).status, 200);

        // The laptop, and what is his
        assert.strictEqual((await app_sent(rig, agent, 'plants', 'laptop', 'Plants')).status, 403);
        assert.strictEqual((await app_sent(rig, agent, 'diary', 'vps1', 'Not a diary')).status, 403);
        for (const [method, url_path] of [['POST', '/api/v1/services/diary/start'], ['POST', '/api/v1/services/diary/stop'], ['DELETE', '/api/v1/apps/diary']]) {
            assert.strictEqual((await asked(rig, agent, method, url_path)).status, 403, `${method} ${url_path}`);
        }
        assert.strictEqual((await rig.visit('diary.localhost', '/')).body, 'Dear diary');

        // Read, and Write
        const reader = await token_make(rig, 'Read', 'It sees the apps and their addresses.');
        assert.deepStrictEqual(await apps_listed(rig, reader), [['diary', `http://diary.localhost:${rig.port}/`]]);
        assert.strictEqual((await app_sent(rig, reader, 'plants', 'vps1', 'Plants')).status, 403);
        const writer = await token_make(rig, 'Write', 'It puts apps up, and updates and removes any app, yours too.');
        assert.strictEqual((await app_sent(rig, writer, 'diary', 'vps1', 'Dear diary, again')).status, 200);
        assert.strictEqual((await rig.visit('diary.localhost', '/')).body, 'Dear diary, again');
        assert.strictEqual((await asked(rig, writer, 'DELETE', '/api/v1/apps/diary')).status, 200);
        const none = await asked(rig, await token_make(rig, 'None', 'It sees no apps. With Create it puts up its own, with Write it changes yours too.', 'Machines'), 'GET', '/api/v1/apps');
        assert.deepStrictEqual([none.status, none.body.error], [403, 'the token "None" may not list the apps']);
    });

});

// A token made on the page as he makes it: a level pressed in Apps, read beside it, and vps1 ticked. A token
// of no right at all is none, so `also` names a section to read as well
async function token_make(rig, level_label, sentence, also)
{
    const [token_form, token_sections_said] = (await Promise.all(['token_form', 'token_sections_said'].map(v => import(path.join(PUBLIC, `${v}.js`))))).map(v => v.default);
    const form = component_drive(token_form, {remotes: ['laptop', 'vps1'], services: ['diary'], services_on: {diary: 'vps1'}});
    form.label = level_label;
    for (const [section_label, pressed] of [['Apps', level_label]].concat((also === undefined) ? [] : [[also, 'Read']])) {
        const section = form.sections.find(v => (v.label === section_label));
        form.click_level(section, section.levels.find(v => (v.label === pressed)));
    }
    const apps = form.sections.find(v => (v.label === 'Apps'));
    assert.deepStrictEqual(form.token_section_said(apps, form.form_item), [sentence]);
    assert.strictEqual(token_sections_said(form.form_item).some(v => (v.label === 'Apps')), (level_label !== 'None'));
    form.remotes_chosen = ['vps1'];
    assert.strictEqual(form.ready, true, form.not_ready_said);
    const {label, remotes, rights, folders, services, apps_own} = form.form_item;
    const made = await rig.call('POST', '/api/v1/tokens', {label, remotes, rights, folders, services, apps_own});
    assert.strictEqual(made.status, 200, JSON.stringify(made.body));
    return made.body.token;
}

async function asked(rig, token, method, url_path, body)
{
    const answer = await fetch_host({port: rig.control_port, host: 'serviceman.localhost', method, path: url_path, token, body});
    return {status: answer.status, body: JSON.parse(answer.body)};
}

// An app of one program that says the text given, sent to a machine by the agent's one call
function app_sent(rig, token, name, machine, said)
{
    const program = `#!/usr/bin/env node\nrequire('http').createServer((req, res) => res.end(${JSON.stringify(said)})).listen(Number(process.env.PORT), '0.0.0.0');\n`;
    return asked(rig, token, 'PUT', `/api/v1/apps/${name}/folder?remote=${machine}&image=node:26-alpine`, zip_bytes([{name: 'bin/run', bytes: Buffer.from(program), mode: 0o755}]));
}

async function apps_listed(rig, token)
{
    return (await asked(rig, token, 'GET', '/api/v1/apps')).body.apps.map(v => [v.name, v.address]);
}
