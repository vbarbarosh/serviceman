const assert = require('assert');
const component_live = require('../../modules/data_browser/tests/component_live');
const fake_ai_box = require('../fake_ai_box');
const fs = require('fs');
const page_fetch_begin = require('../page_fetch_begin');
const path = require('path');
const story_rig = require('./story_rig');
const terminal_connect = require('../../demos/terminal-client/terminal_connect');
const {describe, it} = require('node:test');

const PUBLIC = path.join(__dirname, '..', '..', 'src', 'main', 'public');
const TOKEN = '0123456789abcdef0123456789abcdef';
const RUN = '~/ai-box/bin/run';

// See fenced_agent_opens_a_coding_box_on_its_project.md. ai-box and podman are stand-ins
// (fake_ai_box), and the boxes are made by bubblewrap.
describe('Fenced agent opens a coding box on its project | stories', function () {

    it('has a box on the shop alone, signed in by itself, that ends with its terminal', async function (t) {
        const rig = await story_rig(t, {
            listen: {host: '127.0.0.1', port: 0},
            control: {host: 'serviceman.localhost', port: 0},
            remotes: [{name: 'server', token: TOKEN}],
            services: [],
        });
        const home = path.join(rig.dir, 'home');
        const bin = path.join(rig.dir, 'bin');
        fake_ai_box(home, bin);
        for (const [file, text] of [['shop/prices.txt', 'tea 4\n'], ['.ssh/id', 'private\n'], ['ai-box/data/claude/talks', 'private\n']]) {
            fs.mkdirSync(path.dirname(path.join(home, file)), {recursive: true});
            fs.writeFileSync(path.join(home, file), text);
        }
        const machine = rig.machine_start({token: TOKEN, env: {HOME: home, SHELL: '/bin/bash', PATH: `${bin}:${process.env.PATH}`}});
        await rig.until(async () => (await rig.call('GET', '/api/v1/status')).body.remotes[0].phase === 'online', 'the server dials in');
        const {item, token} = (await rig.call('POST', '/api/v1/tokens', {label: 'the shop\'s agent', remotes: ['server'], rights: ['terminals_fenced'], folders: ['~/shop']})).body;

        // The tick on the token's page, and Save
        t.after(page_fetch_begin(rig.control_port));
        globalThis.document = {visibilityState: 'visible'};
        const [token_form, token_history] = await Promise.all(['token_form', 'token_history'].map(page_of));
        const form = component_live(Object.assign({}, token_form, {mounted: undefined}), {token: item, remotes: ['server'], services: [], services_on: {}});
        t.after(form.close);
        form.vm.fence_with = ['ai-box'];
        await rig.until(() => (form.vm.fence_rows.length > 0), 'the server says whether it can');
        const [{said}] = form.vm.fence_rows;
        if (said !== null) {
            t.skip(said);
            return;
        }
        assert.deepStrictEqual(form.vm.changes, ['ai-box added']);
        await form.vm.click_save();
        assert.deepStrictEqual(form.emitted.find(v => (v[0] === 'saved'))[1].item.fence_with, ['ai-box']);

        // The box, on the shop, and a second one, which finds what Claude kept in the first
        const terminal = await terminal_open(t, rig, token);
        assert.match(await terminal.said(`${RUN} sh -c 'ls -A /claude; cat prices.txt; echo coffee 5 >> prices.txt; echo ours > /claude/login'`), /'\ntea 4\n/, 'nothing is in its Claude yet');
        assert.strictEqual(fs.readFileSync(path.join(home, 'shop', 'prices.txt'), 'utf8'), 'tea 4\ncoffee 5\n');
        assert.match(await terminal.said(`${RUN} cat /claude/login`), /^ours$/m);
        assert.deepStrictEqual(fs.readdirSync(path.join(home, 'ai-box', 'data', 'claude')), ['talks'], 'Hugo\'s own are apart');
        const refused = await terminal.said(`AGENTDIR=~/.ssh ${RUN} cat /agentdir/id`);
        assert.ok(refused.includes(`\nai-box: AGENTDIR names ${home}/.ssh, which is in no folder of this fence: ${home}/shop\n`), refused);

        // A box left open goes with the terminal
        terminal.write(`${RUN} sleep 654\r`);
        await rig.until(() => (sleeping().length > 0), 'a box is open');
        assert.deepStrictEqual((await rig.call('POST', '/api/v1/remotes/server/terminals/work/end')).body, {ended: true});
        await rig.until(() => (sleeping().length === 0), 'it is gone');
        assert.strictEqual(machine.process.exitCode, null);
        const history = component_live(token_history, {token: item});
        t.after(history.close);
        await rig.until(() => (history.vm.known && history.vm.rows.some(v => (history.vm.command_of(v).name === `${RUN} cat /claude/login`))), 'the line is in the history');
    });

});

// The agent's terminal `work`; said(line) enters a line and answers what is shown up to the prompt
// after it
async function terminal_open(t, rig, token)
{
    let screen = '';

    const terminal = terminal_connect({url: `http://127.0.0.1:${rig.control_port}`, remote: 'server', name: 'work', cols: 200, rows: 30, token});
    t.after(() => terminal.close());
    terminal.on('data', v => (screen += v.toString('utf8').replace(/\x1b\[[0-9;?]*[A-Za-z]|\r/g, '')));
    await rig.until(() => /\$ $/.test(screen), 'the prompt');
    return {write: v => terminal.write(v), said};

    async function said(line) {
        screen = '';
        terminal.write(`${line}\r`);
        await rig.until(() => (screen.includes('\n') && /\$ $/.test(screen)), `the end of ${line} in ${JSON.stringify(screen)}`);
        return screen;
    }
}

// The processes of this computer that sleep as the box does
function sleeping()
{
    return fs.readdirSync('/proc').filter(v => /^\d+$/.test(v)).filter(function (pid) {
        try {
            return fs.readFileSync(`/proc/${pid}/cmdline`, 'utf8').startsWith('sleep\0' + '654');
        }
        catch {
            return false;
        }
    });
}

async function page_of(name)
{
    return (await import(path.join(PUBLIC, `${name}.js`))).default;
}
