const assert = require('assert');
const child_process = require('child_process');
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
const PASSWORD = 'horse-battery-staple';

// See terminal_of_an_agent_is_played_the_next_morning.md.
describe('Terminal of an agent is played the next morning | stories', function () {

    it('has every line entered in the token\'s history, and plays the terminal from any of them', async function (t) {
        const rig = await story_rig(t, {
            listen: {host: '127.0.0.1', port: 0},
            control: {host: 'serviceman.localhost', port: 0},
            remotes: [{name: 'vps1', token: TOKEN}],
            services: [],
        });
        const home = path.join(rig.dir, 'home');
        fs.mkdirSync(home);
        fs.writeFileSync(path.join(home, '.bash_profile'), 'PS1="READY "\nPROMPT_COMMAND=\n');
        fs.writeFileSync(path.join(home, 'notes.txt'), 'water the plants\n');
        rig.machine_start({token: TOKEN, env: {HOME: home, SHELL: '/bin/bash'}});
        await rig.until(async () => (await rig.call('GET', '/api/v1/status')).body.remotes[0].phase === 'online', 'vps1 dials in');
        const made = await rig.call('POST', '/api/v1/tokens', {label: 'the coding agent', remotes: ['vps1'], rights: ['terminals']});
        assert.strictEqual(made.status, 200, JSON.stringify(made.body));
        const {item, token} = made.body;

        // The agent's night
        await agent_works(rig, token);

        // The morning: the token's page
        t.after(page_fetch_begin(rig.control_port));
        globalThis.document = {visibilityState: 'visible'};
        const [token_history, token_recording] = await Promise.all(['token_history', 'token_recording'].map(page_of));
        const history = component_live(token_history, {token: item});
        t.after(history.close);
        await rig.until(() => (history.vm.known && (history.vm.rows.length === 5)), 'every line is in the history');
        const {rows} = history.vm;
        assert.deepStrictEqual(rows.map(v => `${history.vm.command_of(v).name} · ${history.vm.line_of(v).replace(/^WebSocket .*/, 'the request')}`), [
            'exit · in the terminal work on vps1',
            `${PASSWORD.length} characters typed, not shown, at "Password:" · in the terminal work on vps1`,
            'read -s -p "Password: " word · in the terminal work on vps1',
            'cat notes.txt · in the terminal work on vps1',
            'Join the terminal · the request',
        ]);

        // A line's page: the terminal as it was when the line was entered, and what came of it
        const {vm} = component_live(token_recording, {token_id: item.id, use: rows[3]});
        await rig.until(() => (vm.part !== null), 'the recording is read');
        function shown() {
            return vm.part.events.slice(0, vm.count).map(v => v.text).join('');
        }
        assert.deepStrictEqual([vm.line_now.what, vm.lines.length, shown().includes('water the plants')], ['cat notes.txt', 4, false]);
        vm.seek(vm.lines[1].moment);
        assert.match(shown(), /water the plants/);

        // The same without serviceman, and nothing secret in any of it
        const kept = path.join(rig.dir, 'state', 'token_terminals', item.id);
        const [cast] = fs.readdirSync(kept).filter(v => v.endsWith('.cast.gz'));
        const [head, ...events] = child_process.execFileSync('zcat', [path.join(kept, cast)]).toString('utf8').trimEnd().split('\n').map(v => JSON.parse(v));
        assert.deepStrictEqual([head.version, head.width, head.height, head.title], [2, 100, 30, 'work on vps1, joined with the coding agent']);
        assert.match(events.map(v => v[2]).join(''), /water the plants/);
        assert.match(fs.readFileSync(path.join(kept, 'commands.log'), 'utf8'), /^\S+Z vps1 work \$ cat notes\.txt$/m);
        const files = fs.readdirSync(path.join(rig.dir, 'state'), {recursive: true, withFileTypes: true}).filter(v => v.isFile()).map(v => path.join(v.parentPath, v.name));
        assert.deepStrictEqual(files.filter(v => child_process.spawnSync('zcat', ['-f', v]).stdout.includes(PASSWORD)), []);
        assert.strictEqual(rig.lines.join('\n').includes(PASSWORD), false);
        const refused = await fetch_host({port: rig.control_port, host: 'serviceman.localhost', path: vm.url, token});
        assert.strictEqual(refused.status, 403);
    });

});

// Joins the terminal `work`, reads a file, types a password at a prompt that hides it, and leaves
// by ending the shell
async function agent_works(rig, token)
{
    let screen = '';

    const terminal = terminal_connect({url: `http://127.0.0.1:${rig.control_port}`, remote: 'vps1', name: 'work', cols: 100, rows: 30, token});
    const closed = new Promise(v => terminal.on('close', v));
    terminal.on('data', v => (screen += v.toString('utf8')));
    for (const [prompt, line] of [[/READY /, 'cat notes.txt'], [/plants[^]*READY /, 'read -s -p "Password: " word'], [/ord: /, PASSWORD], [/READY /, 'exit']]) {
        await rig.until(() => prompt.test(screen), `${prompt} in ${JSON.stringify(screen)}`);
        screen = '';
        terminal.write(`${line}\r`);
    }
    await closed;
}

async function page_of(name)
{
    return (await import(path.join(PUBLIC, `${name}.js`))).default;
}
