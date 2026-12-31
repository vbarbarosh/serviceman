const app_from_config = require('../src/main/src/helpers/app_from_config');
const assert = require('assert');
const component_live = require('../modules/data_browser/tests/component_live');
const config_from_json = require('../src/main/src/helpers/config_from_json');
const control_route_right = require('../src/main/src/helpers/control_route_right');
const fetch_host = require('./fetch_host');
const fs = require('fs');
const http = require('http');
const link_read = require('../src/helpers/link_read');
const link_send_message = require('../src/helpers/link_send_message');
const node_module = require('node:module');
const os = require('os');
const path = require('path');
const server_start = require('../src/main/src/helpers/server_start');
const terminal_connect = require('../demos/terminal-client/terminal_connect');
const test = require('node:test');
const timers = require('timers/promises');
const token_fence = require('../src/main/src/helpers/token_fence');
const {createSSRApp} = require('vue');
const {renderToString} = require('vue/server-renderer');

const REMOTES = {
    vps1: '0123456789abcdef0123456789abcdef',
    vps2: 'fedcba9876543210fedcba9876543210',
    vps3: 'cccccccccccccccccccccccccccccccc',
};
const UNTIL_MS = 10000;

// The page imports a module's file by the name the server serves it at
node_module.registerHooks({
    resolve: function (specifier, context, next) {
        if (specifier === 'terminal/terminal.js') {
            return {url: 'data:text/javascript,export default {}', shortCircuit: true, format: 'module'};
        }
        return next(specifier, context);
    },
});

// The same doors with either right: which terminals are behind them for a fenced one is the
// fence's to say, and nothing else opens to it
test('a token with fenced terminals comes in at the doors of the terminals, and at no other', async function (t) {
    const running = await serviceman_start(t);
    const {item, token} = await token_make(running, {label: 'the coding agent', remotes: ['vps1'], rights: ['terminals_fenced'], folders: ['~/notes', '~/notes']});
    assert.deepStrictEqual([item.rights, item.folders, item.fence_with], [['terminals_fenced'], ['~/notes'], []]);
    assert.deepStrictEqual(token_fence({id: item.id, rights: item.rights, folders: item.folders}), {token: item.id, folders: ['~/notes'], internet: false, ai_box: false});
    assert.deepStrictEqual([token_fence(null), token_fence({id: 'x', rights: ['terminals', 'terminals_fenced'], folders: ['~/notes']})], [null, null], 'the owner\'s and those of a whole machine are in none');
    for (const [method, tail] of [['GET', ''], ['POST', ''], ['POST', '/work/end'], ['POST', '/work/signal'], ['POST', '/work/join']]) {
        const right = control_route_right(method, `/api/v1/remotes/vps1/terminals${tail}`);
        assert.deepStrictEqual([right.right, right.fenced], ['terminals', 'terminals_fenced'], `${method} ${tail}`);
        assert.strictEqual((await call(running, method, `/api/v1/remotes/vps1/terminals${tail}`, undefined, token)).status, 409, 'let in: the machine is not connected');
    }
    for (const [method, asked] of [['GET', '/api/v1/remotes/vps1/fs?path=~/notes'], ['GET', '/api/v1/remotes/vps2/terminals'], ['GET', '/api/v1/fence_check?remote=vps1&folder=~/notes'], ['GET', '/api/v1/tokens'], ['GET', '/api/v1/remotes/vps1/processes']]) {
        assert.strictEqual((await call(running, method, asked, undefined, token)).status, 403, `${method} ${asked}`);
    }

    // It wants the folders, and what is with them is of the few there are
    const wanted = 'the files right, files_read and terminals_fenced are of 1 to 20 folders, such as ~/notes or /srv/data, each one line of up to 500 characters';
    for (const folders of [undefined, [], ['a\nb']]) {
        const answer = await call(running, 'POST', '/api/v1/tokens', {label: 'x', remotes: ['vps1'], rights: ['terminals_fenced'], folders});
        assert.deepStrictEqual([answer.status, answer.body.error], [400, wanted]);
    }
    const online = await token_make(running, {label: 'x', remotes: ['vps1'], rights: ['terminals_fenced'], folders: ['~/notes'], fence_with: ['ai-box', 'the moon', 'internet']});
    assert.deepStrictEqual(online.item.fence_with, ['internet', 'ai-box']);
    const whole = await token_make(running, {label: 'x', remotes: ['vps1'], rights: ['terminals'], folders: ['~/notes'], fence_with: ['internet']});
    assert.deepStrictEqual([whole.item.folders, whole.item.fence_with], [[], []], 'without a fence they mean nothing');
});

test('a fenced token lists, makes, ends and joins the terminals of its own fence, and the owner sees whose each is', async function (t) {
    const running = await serviceman_start(t);
    const {item, token} = await token_make(running, {label: 'the coding agent', remotes: ['vps1'], rights: ['terminals_fenced'], folders: ['~/notes'], fence_with: ['internet']});
    const whole = await token_make(running, {label: 'the deploys', remotes: ['vps1'], rights: ['terminals']});
    const gone = await token_make(running, {label: 'an agent of before', remotes: ['vps1'], rights: ['terminals_fenced'], folders: ['~/old']});
    await call(running, 'GET', '/api/v1/remotes/vps1/terminals', undefined, gone.token);
    assert.strictEqual((await call(running, 'DELETE', `/api/v1/tokens/${gone.item.id}`)).status, 200);
    const fence = {token: item.id, folders: ['~/notes'], internet: true, ai_box: false};
    const kept = [
        {name: '1', created_at: 1, fence: null},
        {name: '2', created_at: 2, fence},
        {name: 'old', created_at: 3, fence: {token: gone.item.id, folders: ['~/old'], internet: false}},
        {name: 'stray', created_at: 4, fence: {token: 'nobody', folders: ['~/stray'], internet: false}},
        // An agent from before fences says nothing of them
        {name: 'plain', created_at: 5},
    ];
    const vps1 = await agent_fake(t, running, 'vps1', ['term_list', 'term_signal', 'term_env', 'term_fence', 'machine_shell'], {
        term_list: {items: kept},
        term_create: v => ({name: v.name, created: true}),
        term_end: {ended: true},
        term_signal: {pgids: [7]},
    });
    const listed = '/api/v1/remotes/vps1/terminals';
    assert.deepStrictEqual((await call(running, 'GET', listed, undefined, token)).body, {items: [kept[1]]});
    assert.deepStrictEqual((await call(running, 'GET', listed, undefined, whole.token)).body, {items: kept}, 'a token learns no label of another');
    assert.deepStrictEqual((await call(running, 'GET', listed)).body.items.map(v => v.opened_with), [undefined, 'the coding agent', 'an agent of before, revoked since', undefined, undefined]);

    // Each call has the fence the token has now; the owner's and a whole one's have none
    vps1.asked.length = 0;
    assert.deepStrictEqual((await call(running, 'POST', listed, {}, token)).body, {name: '3', created: true}, 'the first name nobody has, seen by it or not');
    assert.strictEqual((await call(running, 'POST', `${listed}/2/end`, {}, token)).status, 200);
    assert.strictEqual((await call(running, 'POST', `${listed}/2/signal`, {signal: 'SIGINT'}, token)).status, 200);
    assert.strictEqual((await call(running, 'POST', `${listed}/1/end`, {}, whole.token)).status, 200);
    assert.strictEqual((await call(running, 'POST', `${listed}/1/end`, {})).status, 200);
    assert.deepStrictEqual(vps1.asked.filter(v => (v.method !== 'term_list')).map(v => [v.method, v.params.name, v.params.fence]), [
        ['term_create', '3', fence],
        ['term_end', '2', fence],
        ['term_signal', '2', fence],
        ['term_end', '1', undefined],
        ['term_end', '1', undefined],
    ]);

    // Refused by the machine, a use of the token is a refusal in its history, not a failure
    vps1.answers.term_end = new Error('EACCES: the terminal 1 is not one of this token\'s');
    const refused = await call(running, 'POST', `${listed}/1/end`, {}, token);
    assert.deepStrictEqual([refused.status, refused.body.error], [400, 'remote vps1: EACCES: the terminal 1 is not one of this token\'s']);
    vps1.answers.term_create = new Error('the terminal 2 was opened when its token had other folders: end it, and open it again');
    const terminal = terminal_connect({url: `http://127.0.0.1:${running.control_port}`, remote: 'vps1', name: '2', token});
    const note = await new Promise(v => terminal.on('note', v));
    assert.strictEqual(note, 'remote vps1: the terminal 2 was opened when its token had other folders: end it, and open it again');
    let rows;
    await until(async function () {
        rows = (await call(running, 'GET', `/api/v1/tokens/${item.id}/uses?limit=10`)).body.rows;
        return (rows[0].error === note);
    }, 'the join is in its history');
    assert.deepStrictEqual(rows.slice(0, 2).map(v => [v.right, v.outcome, v.error]), [['terminals_fenced', 'failed', note], ['terminals_fenced', 'refused', refused.body.error]]);
});

test('an open terminal of a fenced token is cut the moment its folders change, and stays when they do not', async function (t) {
    const running = await serviceman_start(t);
    const body = {label: 'the coding agent', remotes: ['vps1'], rights: ['terminals_fenced'], folders: ['~/notes']};
    const {item, token} = await token_make(running, body);
    const vps1 = await agent_fake(t, running, 'vps1', ['term_list', 'term_signal', 'term_env', 'term_fence', 'machine_shell'], {term_create: {name: 'work', created: false}, shell_resize: {}});
    for (const [change, stays] of [[{label: 'the night agent'}, true], [{folders: ['~/notes', '~/more']}, false], [{fence_with: ['internet']}, false], [{fence_with: ['ai-box']}, false], [{rights: ['terminals_fenced', 'terminals']}, true]]) {
        assert.strictEqual((await call(running, 'PUT', `/api/v1/tokens/${item.id}`, body)).status, 200);
        const terminal = terminal_connect({url: `http://127.0.0.1:${running.control_port}`, remote: 'vps1', name: 'work', token});
        let closed = false;
        terminal.on('close', () => (closed = true));
        await new Promise(v => terminal.on('note', v));
        assert.strictEqual((await call(running, 'PUT', `/api/v1/tokens/${item.id}`, Object.assign({}, body, change))).status, 200);
        await (stays ? timers.setTimeout(300) : until(() => closed, `it is cut: ${JSON.stringify(change)}`));
        assert.strictEqual(closed, (stays === false), JSON.stringify(change));
        terminal.close();
    }
    const last = vps1.asked.filter(v => (v.method === 'term_create')).at(-1);
    assert.deepStrictEqual(last.params, {name: 'work', fence: {token: item.id, folders: ['~/notes'], internet: false, ai_box: false}}, 'a join is asked for with no size when it names none');
    const {rows} = (await call(running, 'GET', `/api/v1/tokens/${item.id}/uses?limit=10`)).body;
    assert.deepStrictEqual(Array.from(new Set(rows.map(v => v.cut))).sort(), [null, 'the token has other folders for its terminals now']);
});

// Asked by the token's form for the machines ticked in it, before the token is made
test('each machine is asked whether it can make the fence, and one that cannot is said why by its name', async function (t) {
    const running = await serviceman_start(t);
    const said = {said: 'bubblewrap, which makes the fence, is not on this machine', command: 'sudo apt-get install -y bubblewrap'};
    const vps1 = await agent_fake(t, running, 'vps1', ['term_list', 'term_fence', 'machine_shell'], {fence_check: said});
    await agent_fake(t, running, 'vps2', ['term_list', 'term_signal', 'machine_shell'], {term_list: {items: []}});
    const answer = await call(running, 'GET', '/api/v1/fence_check?remote=vps1&remote=vps2&remote=vps3&remote=vps4&folder=~/notes&folder=/srv/data&with=internet');
    assert.strictEqual(answer.status, 200);
    assert.deepStrictEqual(answer.body, {
        vps1: said,
        vps2: {said: 'its agent is from before fenced terminals: its page says how it updates', command: null},
        vps3: {said: 'it is not connected now: whether it can make a fence is seen once it is', command: null},
        vps4: {said: 'no remote named "vps4"', command: null},
    });
    assert.deepStrictEqual(vps1.asked.at(-1), {method: 'fence_check', params: {folders: ['~/notes', '/srv/data'], internet: true, ai_box: false}});
    vps1.answers.fence_check = new Error('no disk');
    assert.deepStrictEqual((await call(running, 'GET', '/api/v1/fence_check?remote=vps1&folder=~/notes')).body, {vps1: {said: 'remote vps1: no disk', command: null}});
    assert.deepStrictEqual([await call(running, 'GET', '/api/v1/fence_check?remote=vps1')].map(v => [v.status, v.body.error]), [[400, 'a fence is of 1 to 20 folders']]);

    // An agent from before fences is never asked for a terminal in one: it would open a whole shell
    const {token} = await token_make(running, {label: 'the coding agent', remotes: ['vps2'], rights: ['terminals_fenced'], folders: ['~/notes']});
    const old = 'the agent on vps2 is from before fenced terminals — its page says how it updates';
    const made = await call(running, 'POST', '/api/v1/remotes/vps2/terminals', {}, token);
    assert.deepStrictEqual([made.status, made.body.error], [400, old]);
    const terminal = terminal_connect({url: `http://127.0.0.1:${running.control_port}`, remote: 'vps2', name: 'work', token});
    assert.strictEqual(await new Promise(v => terminal.on('note', v)), old);

    // Nor is one from before ai-box in them for that: it would open one without, and not say so
    const boxes = await token_make(running, {label: 'the coding agent', remotes: ['vps1'], rights: ['terminals_fenced'], folders: ['~/notes'], fence_with: ['ai-box']});
    const older = 'from before ai-box in fenced terminals';
    assert.deepStrictEqual((await call(running, 'GET', '/api/v1/fence_check?remote=vps1&folder=~/notes&with=ai-box')).body, {vps1: {said: `its agent is ${older}: its page says how it updates`, command: null}});
    const refused = await call(running, 'POST', '/api/v1/remotes/vps1/terminals', {name: 'work'}, boxes.token);
    assert.deepStrictEqual([refused.status, refused.body.error], [400, `the agent on vps1 is ${older} — its page says how it updates`]);
    const joined = terminal_connect({url: `http://127.0.0.1:${running.control_port}`, remote: 'vps1', name: 'work', token: boxes.token});
    assert.strictEqual(await new Promise(v => joined.on('note', v)), `the agent on vps1 is ${older} — its page says how it updates`);
});

// Fenced is a level of the section Terminals: its folders are typed under it, or are those of
// Files, and each machine ticked says at once whether it can
test('the form of a token fences its terminals in the folders it names, and says of each machine whether it can', async function (t) {
    const answers = {vps1: {said: null, command: null}, vps2: {said: 'no bubblewrap', command: 'sudo apt-get install -y bubblewrap'}, vps3: {said: 'no bubblewrap', command: 'sudo apt-get install -y bubblewrap'}};
    const asked = fetch_answered(t, v => Object.fromEntries(new URLSearchParams(v.split('?')[1]).getAll('remote').map(vv => [vv, answers[vv]])));
    const token_form = await page_of('token_form');
    const {vm, close} = component_live(Object.assign({}, token_form, {mounted: undefined}), {remotes: ['vps1', 'vps2', 'vps3'], services: [], services_on: {}});
    t.after(close);
    vm.label = 'the coding agent';
    const section = vm.sections.find(v => (v.value === 'terminals'));
    vm.click_level(section, section.levels.find(v => (v.label === 'Fenced')));
    assert.deepStrictEqual([vm.fenced, vm.folders_under, vm.not_ready_said], [true, 'terminals', 'Its terminals want a folder: one a line, under Terminals.']);
    for (const whole of ['~', '~/', '/', '/home', '~/notes\n/home/']) {
        vm.folders = whole;
        assert.strictEqual(vm.not_ready_said, 'A fence around a whole home keeps nothing apart: name folders in it.', whole);
    }
    vm.folders = '~/notes\n\n /srv/data ';
    vm.fence_with = ['internet'];
    assert.deepStrictEqual([vm.not_ready_said, vm.fence_query, vm.fence_asking], ['', '', false], 'no machine yet, nothing to ask');

    vm.remotes_chosen = ['vps1'];
    vm.remotes_chosen = ['vps1', 'vps2', 'vps3'];
    await until(() => (vm.fence_rows.length > 0), 'the machines answer');
    assert.deepStrictEqual(asked, ['/api/v1/fence_check?remote=vps1&remote=vps2&remote=vps3&folder=%7E%2Fnotes&folder=%2Fsrv%2Fdata&with=internet'], 'once, for the last of it');
    assert.deepStrictEqual(vm.fence_rows, [{names: 'vps1', said: null, command: null}, {names: 'vps2 and vps3', said: 'no bubblewrap', command: 'sudo apt-get install -y bubblewrap'}]);
    answers.vps2 = answers.vps1;
    await vm.fence_ask();
    assert.deepStrictEqual(vm.fence_rows.map(v => [v.names, v.said]), [['vps1 and vps2', null], ['vps3', 'no bubblewrap']], 'asked again once it is mended');
    const {label, remotes, rights, folders, fence_with} = vm.form_item;
    assert.deepStrictEqual({label, remotes, rights, folders, fence_with}, {label: 'the coding agent', remotes: ['vps1', 'vps2', 'vps3'], rights: ['terminals_fenced'], folders: ['~/notes', '/srv/data'], fence_with: ['internet']});

    // With files too the folders are one list, typed there; without the fence there is nothing to ask
    const files = vm.sections.find(v => (v.value === 'files'));
    vm.click_level(files, files.levels.find(v => (v.label === 'Read')));
    assert.strictEqual(vm.folders_under, 'files');
    vm.click_level(section, section.levels.find(v => (v.label === 'Write')));
    await vm.$nextTick();
    assert.deepStrictEqual([vm.fenced, vm.fence_query, vm.fence_rows, vm.fence_asking], [false, '', [], false]);

    // Drawn, a token that is fenced has its folders, the internet and ai-box once each. On its page its files
    // and its terminals have the same folders, under both
    const kept = {id: 't1', label: 'the coding agent', remotes: ['vps1'], rights: ['terminals_fenced'], folders: ['~/notes'], fence_with: ['ai-box'], services: [], apps_own: false, apps: []};
    const props = {remotes: ['vps1'], services: [], services_on: {}};
    for (const [rights, under] of [[['terminals_fenced'], ['internet', 'ai-box', '~/notes']], [['files', 'terminals_fenced'], ['internet', 'ai-box', '~/notes']], [['files'], ['~/notes']]]) {
        const page = await renderToString(createSSRApp(token_form, Object.assign({token: Object.assign({}, kept, {rights})}, props)));
        assert.deepStrictEqual(Array.from(page.matchAll(/aria-label="What it may do with (\w+)"|value="(~\/notes|internet|ai-box)"/g), v => v[1] || v[2]), ['Machines', 'Files', 'Terminals', ...under, 'Apps', 'Forwards']);
        assert.deepStrictEqual(Array.from(page.matchAll(/<input[^>]*>/g), v => v[0]).filter(v => / checked/.test(v)).map(v => v.match(/ value="([^"]*)"/)[1]), under.includes('ai-box') ? ['ai-box', 'vps1'] : ['vps1']);
    }

    // In the form of a new one they stand under the level
    const begun = {mode: 'page', label: kept.label, remotes_chosen: ['vps1'], rights_chosen: kept.rights, folders: '~/notes', fence_with: ['ai-box']};
    function data() {
        return Object.assign(token_form.data.call(this), begun);
    }
    const html = await renderToString(createSSRApp(Object.assign({}, token_form, {data}), props));
    const drawn = Array.from(html.matchAll(/aria-label="What it may do with (\w+)"|id="(tk-folders|tk-internet|tk-ai-box)"/g), v => v[1] || v[2]);
    assert.deepStrictEqual(drawn, ['Machines', 'Files', 'Terminals', 'tk-folders', 'tk-internet', 'tk-ai-box', 'Apps', 'Forwards']);
    assert.deepStrictEqual(Array.from(html.matchAll(/<input id="(tk-internet|tk-ai-box)"[^>]* checked/g), v => v[1]), ['tk-ai-box']);
});

test('a machine\'s fenced terminals are marked in its list, with whose each is and what it sees', async function (t) {
    const remote_shell = await page_of('remote_shell');
    const items = [
        {name: '1', created_at: 1, fence: null},
        {name: '2', created_at: 2, fence: {token: 'a1', folders: ['~/notes', '/srv/data'], internet: true}, opened_with: 'the coding agent'},
        {name: 'stray', created_at: 3, fence: {token: 'b2', folders: ['~/stray'], internet: false, ai_box: true}},
    ];
    const html = await renderToString(createSSRApp(remote_shell.components['term-tabs'], {items, pick: '1', machine: 'vps1', error: null, commands: [], asking: null, ending: ''}));
    assert.deepStrictEqual(Array.from(html.matchAll(/class="term-tab-name" title="([^"]*)"[^>]*>(.*?)<\/button>/gs), v => [v[2].replace(/<!--.*?-->|<[^>]*>/g, '').trim(), v[1]]), [
        ['1 · Shell', 'Kept running on vps1'],
        ['2 · Shell fenced', 'Kept running on vps1\nOpened with the token &quot;the coding agent&quot;\nIt sees ~/notes, /srv/data, the machine&#39;s programs and the internet, nothing else'],
        ['stray fenced', 'Kept running on vps1\nIt sees ~/stray and the machine&#39;s programs, nothing else, and opens ai-box&#39;s boxes on those folders'],
    ]);
});

// serviceman with three machines, none dialled in; stopped when the test ends
async function serviceman_start(t)
{
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'serviceman-fence-'));
    t.after(() => fs.rmSync(dir, {recursive: true, force: true}));
    const app = app_from_config(config_from_json({
        listen: {host: '127.0.0.1', port: 0},
        control: {host: 'serviceman.localhost', port: 0},
        remotes: Object.keys(REMOTES).map(v => ({name: v, token: REMOTES[v]})),
        services: [],
    }, path.join(dir, 'serviceman.json')));
    app.state_dir = path.join(dir, 'data');
    const servers = await server_start(app);
    t.after(function () {
        for (const door of [servers.server, servers.control]) {
            door.close();
            door.closeAllConnections();
        }
    });
    return {app, control_port: servers.control.address().port};
}

async function token_make(running, body)
{
    const answer = await call(running, 'POST', '/api/v1/tokens', body);
    assert.strictEqual(answer.status, 200, JSON.stringify(answer.body));
    return answer.body;
}

// A request at the control door, the owner's when it names no token
async function call(running, method, asked, body, token)
{
    const answer = await fetch_host({port: running.control_port, host: 'serviceman.localhost', method, path: asked, body: (body === undefined) ? undefined : JSON.stringify(body), token: token || fetch_host.OWNER_TOKEN});
    return {status: answer.status, body: JSON.parse(answer.body)};
}

// A machine's agent as serviceman hears it: what it `can`, and what it answers to each call, by
// its method: a value, an Error for a refusal, or a function of what was asked. Its streams stay
// open and say nothing.
//
//     out    {asked: [{method, params}], answers}
function agent_fake(t, running, name, can, answers)
{
    const fake = {asked: [], answers};
    return new Promise(function (resolve, reject) {
        const request = http.request({host: '127.0.0.1', port: running.control_port, path: '/api/v1/remote', headers: {connection: 'Upgrade', upgrade: 'serviceman', authorization: `Bearer ${REMOTES[name]}`}});
        request.on('upgrade', function (answer, socket) {
            t.after(() => socket.destroy());
            socket.on('error', function () {});
            link_read(socket, function (kind, body) {
                const message = (kind === 'm') ? JSON.parse(body.toString('utf8')) : {};
                if (message.type === 'call') {
                    link_send_message(socket, Object.assign({type: 'reply', id: message.id}, answer_to(message)));
                }
            });
            link_send_message(socket, {
                type: 'hello',
                agent: '1.40.1',
                resources: {hostname: name, platform: 'linux', arch: 'x64', node: process.version, docker: null, can, addresses: [], cpu: {count: 1, model: 'cpu'}, mem: {total: 1024*1024*1024}, disk: {path: '/', total: 1024*1024*1024, free: 1024*1024}},
                stats: {mem_free: 1024*1024, disk_free: 1024*1024, uptime_ms: 1000, load: 0},
            });
            until(() => (running.app.remote_by_name[name].state.phase === 'online'), `${name} dials in`).then(() => resolve(fake), reject);
        });
        request.on('error', reject);
        request.end();
    });

    function answer_to(message) {
        if (fake.answers[message.method] === undefined) {
            return {ok: false, error: `no ${message.method} here`};
        }
        fake.asked.push({method: message.method, params: message.params});
        const given = fake.answers[message.method];
        const value = (typeof given === 'function') ? given(message.params) : given;
        return (value instanceof Error) ? {ok: false, error: value.message} : {ok: true, value};
    }
}

async function page_of(name)
{
    return (await import(`../src/main/public/${name}.js`)).default;
}

// What the page asks for with fetch until the test ends, each answered with answer(url)
function fetch_answered(t, answer)
{
    const before = globalThis.fetch;
    const out = [];
    t.after(() => (globalThis.fetch = before));
    globalThis.fetch = async function (url) {
        out.push(url);
        return {ok: true, status: 200, json: async () => answer(url), text: async () => JSON.stringify(answer(url))};
    };
    return out;
}

async function until(ready, what)
{
    const end = Date.now() + UNTIL_MS;
    while (!(await ready())) {
        assert.ok(Date.now() < end, `${what}: not within ${UNTIL_MS}ms`);
        await timers.setTimeout(20);
    }
}
