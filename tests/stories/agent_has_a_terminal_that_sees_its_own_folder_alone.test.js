const assert = require('assert');
const component_live = require('../../modules/data_browser/tests/component_live');
const fetch_host = require('../fetch_host');
const fs = require('fs');
const page_fetch_begin = require('../page_fetch_begin');
const path = require('path');
const story_rig = require('./story_rig');
const terminal_connect = require('../../demos/terminal-client/terminal_connect');
const {describe, it} = require('node:test');

const PUBLIC = path.join(__dirname, '..', '..', 'src', 'main', 'public');
const TOKEN = '0123456789abcdef0123456789abcdef';

// See agent_has_a_terminal_that_sees_its_own_folder_alone.md.
describe('Agent has a terminal that sees its own folder alone | stories', function () {

    it('has the notes and the programs in it and nothing else of the server, and is in the list, marked', async function (t) {
        const rig = await story_rig(t, {
            listen: {host: '127.0.0.1', port: 0},
            control: {host: 'serviceman.localhost', port: 0},
            remotes: [{name: 'server', token: TOKEN}],
            services: [],
        });
        const home = path.join(rig.dir, 'home');
        for (const [name, file, text] of [['notes', 'todo.md', '- water the plants\n'], ['taxes', '2026.txt', 'private\n']]) {
            fs.mkdirSync(path.join(home, name), {recursive: true});
            fs.writeFileSync(path.join(home, name, file), text);
        }
        rig.machine_start({token: TOKEN, env: {HOME: home, SHELL: '/bin/bash'}});
        await rig.until(async () => (await rig.call('GET', '/api/v1/status')).body.remotes[0].phase === 'online', 'the server dials in');

        // The token's form: Sandboxed, the folder, the server ticked
        t.after(page_fetch_begin(rig.control_port));
        globalThis.document = {visibilityState: 'visible'};
        const [token_form, token_history] = await Promise.all(['token_form', 'token_history'].map(page_of));
        const form = component_live(Object.assign({}, token_form, {mounted: undefined}), {remotes: ['server'], services: [], services_on: {}});
        t.after(form.close);
        const terminals = form.vm.sections.find(v => (v.label === 'Terminals'));
        form.vm.label = 'the coding agent';
        form.vm.click_level(terminals, terminals.levels.find(v => (v.label === 'Sandboxed')));
        form.vm.folders = '~/notes';
        form.vm.remotes_chosen = ['server'];
        await rig.until(() => (form.vm.fence_rows.length > 0), 'the server says whether it can');
        const [{said}] = form.vm.fence_rows;
        if (said !== null) {
            t.skip(said);
            return;
        }
        await form.vm.create_click();
        const {item, token} = form.emitted.find(v => (v[0] === 'made'))[1];

        // The agent's terminal, and one of Otto's own beside it
        assert.strictEqual((await rig.call('POST', '/api/v1/remotes/server/terminals', {name: 'mine'})).status, 200);
        const shown = await agent_works(rig, token, ['cat todo.md', 'cat ~/taxes/2026.txt', 'ls -A ~', 'node -e "console.log(6*7)"', 'echo "- prune the vine" >> todo.md']);
        assert.match(shown[0], /^- water the plants$/m);
        assert.match(shown[1], /No such file or directory/);
        assert.match(shown[2], /^notes$/m);
        assert.doesNotMatch(shown.join('\n'), /private|^taxes$/m);
        assert.match(shown[3], /^42$/m);
        assert.strictEqual(fs.readFileSync(path.join(home, 'notes', 'todo.md'), 'utf8'), '- water the plants\n- prune the vine\n');
        const as_agent = {port: rig.control_port, host: 'serviceman.localhost', token};
        const seen = await fetch_host(Object.assign({method: 'GET', path: '/api/v1/remotes/server/terminals'}, as_agent));
        assert.deepStrictEqual(JSON.parse(seen.body).items.map(v => v.name), ['work']);
        const refused = await fetch_host(Object.assign({method: 'POST', path: '/api/v1/remotes/server/terminals/mine/end', body: '{}'}, as_agent));
        assert.match(JSON.parse(refused.body).error, /the terminal mine is not one of this token's$/);

        // The morning
        const listed = (await rig.call('GET', '/api/v1/remotes/server/terminals')).body.items;
        assert.deepStrictEqual(listed.map(v => [v.name, (v.fence === null) ? null : v.fence.folders, v.opened_with]), [['mine', null, undefined], ['work', ['~/notes'], 'the coding agent']]);
        const history = component_live(token_history, {token: item});
        t.after(history.close);
        await rig.until(() => (history.vm.known && history.vm.rows.some(v => (history.vm.command_of(v).name === 'cat todo.md'))), 'its lines are in the history');
        const lines = history.vm.rows.map(v => history.vm.command_of(v).name);
        assert.ok(lines.includes('cat ~/taxes/2026.txt'), lines.join('\n'));

        // Kept running by the server itself, they would outlive the story
        for (const {name} of listed) {
            assert.deepStrictEqual((await rig.call('POST', `/api/v1/remotes/server/terminals/${name}/end`)).body, {ended: true});
        }
        await rig.until(async () => ((await rig.call('GET', '/api/v1/remotes/server/terminals')).body.items.length === 0), 'both end');
    });

});

// Joins the terminal `work`, runs these lines in it one after another, and leaves it running
//
//     out    what each printed
async function agent_works(rig, token, lines)
{
    const out = [];
    let screen = '';

    const terminal = terminal_connect({url: `http://127.0.0.1:${rig.control_port}`, remote: 'server', name: 'work', cols: 100, rows: 30, token});
    const closed = new Promise(v => terminal.on('close', v));
    terminal.on('data', v => (screen += v.toString('utf8').replace(/\x1b\[[0-9;?]*[A-Za-z]|\r/g, '')));
    await rig.until(() => /\$ $/.test(screen), 'the prompt');
    for (const line of lines) {
        screen = '';
        terminal.write(`${line}\r`);
        await rig.until(() => (screen.includes('\n') && /\$ $/.test(screen)), `the end of ${line} in ${JSON.stringify(screen)}`);
        out.push(screen);
    }
    terminal.close();
    await closed;
    return out;
}

async function page_of(name)
{
    return (await import(path.join(PUBLIC, `${name}.js`))).default;
}
