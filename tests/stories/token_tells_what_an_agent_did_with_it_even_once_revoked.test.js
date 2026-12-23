const assert = require('assert');
const child_process = require('child_process');
const component_live = require('../../modules/data_browser/tests/component_live');
const fetch_host = require('../fetch_host');
const fs = require('fs');
const page_fetch_begin = require('../page_fetch_begin');
const path = require('path');
const story_rig = require('./story_rig');
const {describe, it} = require('node:test');

const PUBLIC = path.join(__dirname, '..', '..', 'src', 'main', 'public');
const TOKEN = '0123456789abcdef0123456789abcdef';

// See token_tells_what_an_agent_did_with_it_even_once_revoked.md.
describe('Token tells what an agent did with it, even once revoked | stories', function () {

    it('has every use on the token\'s page, what was refused with the reason, and keeps it all when the token is revoked', async function (t) {
        const rig = await story_rig(t, {
            listen: {host: '127.0.0.1', port: 0},
            control: {host: 'serviceman.localhost', port: 0},
            remotes: [{name: 'vps1', token: TOKEN}],
            services: [],
        });
        const vps = rig.machine_start({token: TOKEN});
        await rig.until(async () => (await rig.call('GET', '/api/v1/status')).body.remotes[0].phase === 'online', 'vps1 dials in');
        const notes = path.join(vps.dir, 'notes');
        fs.mkdirSync(notes);
        const made = await rig.call('POST', '/api/v1/tokens', {label: 'the coding agent', remotes: ['vps1'], rights: ['files'], folders: [notes]});
        assert.strictEqual(made.status, 200, JSON.stringify(made.body));
        const {item, token} = made.body;

        // The agent's night
        function agent_asks(method, url_path, body) {
            return fetch_host({port: rig.control_port, host: 'serviceman.localhost', method, path: url_path, token, headers: {'user-agent': 'coding-agent/2.1'}, body});
        }
        const at = '/api/v1/remotes/vps1/fs';
        const answers = [
            await agent_asks('GET', `${at}?path=${encodeURIComponent(notes)}`),
            await agent_asks('POST', `${at}/mkdir`, JSON.stringify({path: `${notes}/2026`})),
            await agent_asks('POST', `${at}/upload?dir=${encodeURIComponent(`${notes}/2026`)}&name=plan.md`, 'the text of the plan'),
            await agent_asks('GET', `${at}/file/etc/hostname`),
            await agent_asks('GET', '/api/v1/secrets'),
        ];
        assert.deepStrictEqual(answers.map(v => v.status), [200, 200, 200, 502, 403]);
        assert.strictEqual(fs.readFileSync(path.join(notes, '2026', 'plan.md'), 'utf8'), 'the text of the plan');

        // The morning: the token's page
        t.after(page_fetch_begin(rig.control_port));
        globalThis.document = {visibilityState: 'visible'};
        const [token_history, token_use_answer, token_use_name] = await Promise.all(['token_history', 'token_use_answer', 'token_use_name'].map(page_of));
        async function history_open() {
            const out = component_live(token_history, {token: item});
            t.after(out.close);
            await rig.until(() => (out.vm.known && (out.vm.busy === false)), 'the history is read');
            return out;
        }
        const page = await history_open();
        assert.deepStrictEqual(page.vm.rows.map(v => `${token_use_name(v)} · ${v.remote} · ${token_use_answer(v).text}`), [
            'GET /api/v1/secrets · null · refused',
            'Read the file: /etc/hostname · vps1 · refused',
            `Write the file: ${notes}/2026/plan.md · vps1 · 200`,
            `Make the folder: ${notes}/2026 · vps1 · 200`,
            `List the folder: ${notes} · vps1 · 200`,
        ]);
        assert.ok(page.vm.rows.every(v => ((v.agent === 'coding-agent/2.1') && (v.from === '127.0.0.1') && Number.isInteger(v.ms) && (Date.now() - Date.parse(v.at) < 60000))));
        assert.deepStrictEqual(page.vm.chips.map(v => `${v.label} ${v.count}`), ['All 5', 'Changes 2', 'Refused 2', 'Failed 0']);
        page.vm.click_chip(page.vm.chips[2]);
        await rig.until(() => (page.vm.busy === false), 'the refused ones are read');
        assert.deepStrictEqual(page.vm.rows.map(v => v.error.replace(/^.*: /, '')), ['the token "the coding agent" has no right to this', '"/etc/hostname" is outside the folders this token may use']);

        // Revoked: refused at once, and all it did is still there
        assert.strictEqual((await rig.call('DELETE', `/api/v1/tokens/${item.id}`)).status, 200);
        assert.strictEqual((await agent_asks('GET', at)).status, 401);
        const {revoked, tokens} = (await rig.call('GET', '/api/v1/tokens')).body;
        assert.deepStrictEqual([tokens, revoked.map(v => v.label)], [[], ['the coding agent']]);
        assert.strictEqual((await history_open()).vm.rows.length, 5);

        // The same without serviceman: files, and nothing secret in them
        const kept = path.join(rig.dir, 'state', 'token_uses', item.id);
        const lines = child_process.execFileSync('zcat', ['-f'].concat(fs.readdirSync(kept).filter(v => v.includes('.jsonl')).map(v => path.join(kept, v)))).toString('utf8');
        assert.strictEqual(lines.split('\n').filter(v => v.includes('/mkdir')).length, 1);
        assert.deepStrictEqual([token, 'the text of the plan'].filter(v => lines.includes(v)), []);
    });

});

async function page_of(name)
{
    return (await import(path.join(PUBLIC, `${name}.js`))).default;
}
