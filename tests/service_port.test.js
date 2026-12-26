const assert = require('assert');
const component_drive = require('./component_drive');
const node_module = require('module');
const path = require('path');
const test = require('node:test');
const url = require('url');

const MODULES = path.join(__dirname, '..', 'modules');
const PUBLIC = path.join(__dirname, '..', 'src', 'main', 'public');
const CONFIG = '/api/v1/config';
const TASKS = {name: 'tasks', type: 'shell', remotes: ['laptop'], publish: {host: 'tasks.example.com', port: 8082}, command: 'python3 -m http.server 8099', policy: {start: 'always'}};
const NOTES = {name: 'notes', type: 'docker', remotes: ['server'], publish: {host: 'notes.example.com', port: 8082}, cwd: '~/apps/notes'};
const COMPOSE = 'services:\n  notes:\n    image: "demo/notes"\n    ports:\n      - "127.0.0.1::8082"\n    volumes:\n      - "./data/data:/data"\n';

// The page's imports as its server gives them: a module's file by the module's name, and the page's
// own file from a module's '../../'
node_module.registerHooks({
    resolve: function (specifier, context, next) {
        const parent = (context.parentURL === undefined) ? '' : url.fileURLToPath(context.parentURL);
        if (specifier.startsWith('../../') && parent.startsWith(MODULES + path.sep)) {
            return next(url.pathToFileURL(path.join(PUBLIC, specifier.slice('../../'.length))).href, context);
        }
        if (specifier.startsWith('file_manager/')) {
            return next(url.pathToFileURL(path.join(MODULES, 'file_manager', 'ui', specifier.slice('file_manager/'.length))).href, context);
        }
        return next(specifier, context);
    },
});

test('the port inside is changed where a compose file publishes it, and nowhere else', async function () {
    const put = await imported('compose_port_put');
    assert.strictEqual(put(COMPOSE, 8082, 3001), COMPOSE.replace('8082', '3001'));
    for (const [line, now] of [
        ['- "127.0.0.1:18080:8082"', '- "127.0.0.1:18080:3001"'],
        ['- 8082:8082', '- 8082:3001'],
        ['- "${PORT:-9000}:8082/tcp"   # the page', '- "${PORT:-9000}:3001/tcp"   # the page'],
        ["- '8082'", "- '3001'"],
        ['- target: 8082', '- target: 3001'],
    ]) {
        assert.strictEqual(put(`services:\n  web:\n    ports:\n      ${line}\n`, 8082, 3001), `services:\n  web:\n    ports:\n      ${now}\n`);
    }
    assert.strictEqual(put('services:\n  web:\n    ports: ["127.0.0.1::8082"]\n', 8082, 3001), 'services:\n  web:\n    ports: ["127.0.0.1::3001"]\n');
    assert.strictEqual(put('services:\n  web:\n    ports:\n      - "18082:80"\n      - "8082:80"\n', 8082, 3001), null, 'those are ports of the machine');
    assert.strictEqual(put('services:\n  web:\n    ports:\n      - 8082\n  api:\n    ports:\n      - 81:8082\n', 8082, 3001), null, 'which of the two is a person\'s to say');
});

test('a program takes the port in its settings, the rest of them as they were, and starts again', async function (t) {
    const use = await imported('service_port_use');
    const asked = asked_of(t, {[`GET ${CONFIG}`]: {text: JSON.stringify({services: [NOTES, TASKS]})}});
    await use(service_of(TASKS), 8099);
    assert.deepStrictEqual(asked, [
        [`GET ${CONFIG}`],
        ['PUT /api/v1/services/tasks', JSON.stringify({service: Object.assign({}, TASKS, {publish: {host: 'tasks.example.com', port: 8099}})})],
        ['POST /api/v1/services/tasks/restart'],
    ]);
});

test('a docker service kept as a folder takes it in its compose file first, which publishes it', async function (t) {
    const use = await imported('service_port_use');
    const answers = {
        [`GET ${CONFIG}`]: {text: JSON.stringify({services: [NOTES, TASKS]})},
        'GET /api/v1/remotes/server/fs?path=~%2Fapps%2Fnotes': {path: '/home/user/apps/notes', items: [{name: 'data', kind: 'dir'}, {name: 'compose.yaml', kind: 'file'}]},
        'GET /api/v1/remotes/server/fs/file/home/user/apps/notes/compose.yaml': COMPOSE,
    };
    const asked = asked_of(t, answers);
    await use(service_of(NOTES), 3001);
    assert.deepStrictEqual(asked.slice(3), [
        ['POST /api/v1/remotes/server/fs/upload?dir=%2Fhome%2Fuser%2Fapps%2Fnotes&name=compose.yaml', COMPOSE.replace('8082', '3001')],
        ['PUT /api/v1/services/notes', JSON.stringify({service: Object.assign({}, NOTES, {publish: {host: 'notes.example.com', port: 3001}})})],
        ['POST /api/v1/services/notes/restart'],
    ]);

    // Written there by a press whose settings were then refused, or by hand: only the settings are left
    answers['GET /api/v1/remotes/server/fs/file/home/user/apps/notes/compose.yaml'] = COMPOSE.replace('8082', '3001');
    asked.length = 0;
    await use(service_of(NOTES), 3001);
    assert.deepStrictEqual(asked.slice(3).map(v => v[0]), ['PUT /api/v1/services/notes', 'POST /api/v1/services/notes/restart']);

    // Written in a way of the person's own: nothing is changed anywhere
    answers['GET /api/v1/remotes/server/fs/file/home/user/apps/notes/compose.yaml'] = COMPOSE.replace(':8082', ':${INSIDE}');
    asked.length = 0;
    await assert.rejects(use(service_of(NOTES), 3001), {message: '8082 does not stand in one place of its compose.yaml: write 3001 there, and in its settings'});
    assert.strictEqual(asked.length, 3);
});

test('the note says where it listens, with a button for each port that would answer', async function (t) {
    const service_note = await imported('service_note');
    const view = Object.assign(service_of(TASKS), {phase: 'starting', doing: 'waiting for an answer on 127.0.0.1:8082 — it listens on 8099, not on 8082'});
    view.instances[0].listens = {text: 'it listens on 8099, not on 8082', ports: [8099]};
    const note = component_drive(service_note, {view, machine: {name: 'laptop', phase: 'online'}});
    assert.strictEqual(note.note.text, 'It is up once it answers on port 8082. It listens on 8099, not on 8082.');
    assert.deepStrictEqual(note.note.ports, [8099]);
    assert.strictEqual(note.port_title(8099), 'Puts 8099 in place of 8082 in its settings, and starts it again');

    const asked = asked_of(t, {[`GET ${CONFIG}`]: {text: JSON.stringify({services: []})}});
    await note.port_use(8099);
    assert.strictEqual(note.port_error, 'Port 8099 was not taken: it is not in the config any more');
    assert.strictEqual(note.port_busy, false, 'it can be pressed again');
    assert.strictEqual(asked.length, 1);

    Object.assign(view, {phase: 'failed', doing: null, said: ['Serving HTTP on 0.0.0.0 port 8099'], failures: 1});
    assert.strictEqual(note.note.text, 'Nothing answered on port 8082. It listens on 8099, not on 8082. Its last lines:');
    assert.deepStrictEqual(note.note.ports, [8099]);
    note.machine.phase = 'offline';
    assert.strictEqual(note.note.ports, undefined, 'nothing can be started there');
});

async function imported(name)
{
    return (await import(path.join(PUBLIC, `${name}.js`))).default;
}

// A service as the status has it
function service_of(entry)
{
    const instance = {slot: 1, remote: entry.remotes[0], phase: 'starting', starting_ms: 12000, next_try_ms: null, restarts: 0, exit: null, ran_ms: null, listens: null};
    return Object.assign({}, entry, {phase: 'starting', doing: null, copy: null, progress: null, progress_text: null, said: [], held: false, stopped_at: null, failures: 0, gave_up: false, error: null, instances: [instance]});
}

// What the page asked, each {method address, body}, answered with what is given for it, or with {}
function asked_of(t, answers)
{
    const out = [];
    const before = globalThis.fetch;
    t.after(function () {
        globalThis.fetch = before;
    });
    globalThis.fetch = async function (url, options) {
        const {method = 'GET', body} = options || {};
        out.push((body === undefined) ? [`${method} ${url}`] : [`${method} ${url}`, (typeof body === 'string') ? body : await body.text()]);
        const answer = answers[`${method} ${url}`];
        return new Response((typeof answer === 'string') ? answer : JSON.stringify(answer || {}));
    };
    return out;
}
