const assert = require('assert');
const component_from_file = require('./component_from_file');
const folder_env_inside = require('../src/main/src/helpers/folder_env_inside');
const path = require('path');
const test = require('node:test');
const timers = require('timers/promises');
const {Comment, createRenderer, createSSRApp, h, nextTick} = require('vue');
const {renderToString} = require('vue/server-renderer');

const PUBLIC = path.join(__dirname, '..', 'src', 'main', 'public');

// The policy where a service says nothing of it
const GIVEN = {start: 'on_demand', restart: 'on_failure', stop_after_idle: '10m', request_timeout: '60s'};
const TABS = [
    {key: 'overview', label: 'Overview', icon: '<path d="M4 4h16"/>'},
    {key: 'logs', label: 'Logs', icon: '<path d="M4 8h16"/>'},
];

test('what runs a service is one sentence, whatever its kind', async function () {
    const cases = [
        [{type: 'docker', image: 'grafana/grafana:11', publish: {port: 3000}}, 'the docker image grafana/grafana:11, on port 3000'],
        [{type: 'docker', image: 'grafana/grafana:11', network: 'shop', publish: {port: 3000}}, 'the docker image grafana/grafana:11, on port 3000, in the network shop'],
        [{type: 'docker', cwd: '/srv/wiki', publish: {port: 8080}}, 'docker compose up -d in /srv/wiki, on port 8080'],
        [{type: 'shell', command: 'node server.js', cwd: '/srv/notes', publish: {port: 8080}}, 'node server.js on the machine itself, on port 8080'],
        [{type: 'shell', command: 'node worker.js'}, 'node worker.js on the machine itself'],
        [{type: 'shell', command: 'bin/run', image: 'node:26-alpine', cwd: '/srv/notes', publish: {port: 8080}}, 'bin/run in a docker container of node:26-alpine, on port 8080'],
        [{type: 'shell', command: 'bin/run', image: 'node:26-alpine', devices: ['/dev/kvm'], publish: {port: 8080}}, 'bin/run in a docker container of node:26-alpine, given /dev/kvm, on port 8080'],
        [{type: 'shell', argv: ['node', 'server.js', '--port', '8080'], publish: {port: 8080}}, 'node server.js --port 8080 on the machine itself, on port 8080'],
        [{type: 'external', upstream: 'http://192.0.2.10:9000'}, 'already answers at http://192.0.2.10:9000'],
        [{type: 'external', socket: '/run/notes.sock'}, 'already runs, and listens on /run/notes.sock'],
        [{type: 'files', folder: '/srv/site'}, 'the files in /srv/site'],
    ];
    for (const [service, said] of cases) {
        assert.strictEqual(text_of(await said_of('runs', service)), said);
    }
});

// What a person wrote is told from the words around it, so that it can be read off at a glance
test('what was written in the config is code, the words around it are muted', async function () {
    assert.deepStrictEqual(await said_of('runs', {type: 'shell', command: 'bin/run', image: 'node:26-alpine', publish: {port: 8080}}), [
        {text: 'bin/run', code: true},
        {text: ' in a docker container of ', muted: true},
        {text: 'node:26-alpine', code: true},
        {text: ', on port ', muted: true},
        {text: '8080', code: true},
    ]);
});

test('files kept by serviceman are said with the machine they are on and the repository they are from', async function () {
    assert.strictEqual(text_of(await said_of('runs', {type: 'files'})), 'its own files, kept by serviceman');
    assert.strictEqual(text_of(await said_of('runs', {type: 'files'}, 'vps1')), 'its own files, kept by serviceman on vps1');
    const said = await said_of('runs', {type: 'files', github: 'https://github.com/example/games'}, 'vps1');
    assert.strictEqual(text_of(said), 'its own files, kept by serviceman on vps1, from github.com/example/games');
    assert.deepStrictEqual(said.at(-1), {text: 'github.com/example/games', href: 'https://github.com/example/games'});
});

// A row is one line of a card: the whole of a script in it would push the others off the screen
test('a command longer than its row is cut, one that just fits is not', async function () {
    const fits = 'x'.repeat(110);
    assert.strictEqual((await said_of('runs', {type: 'shell', command: fits}))[0].text, fits);
    const [cut] = await said_of('runs', {type: 'shell', command: `${fits}y`});
    assert.deepStrictEqual([cut.text.length, cut.text], [110, `${'x'.repeat(109)}…`]);
    const [lines] = await said_of('runs', {type: 'shell', command: 'node server.js \\\n    --port 8080\necho over'});
    assert.strictEqual(lines.text, 'node server.js --port 8080 echo over', 'its lines are one');
});

test('what an image keeps is the paths it names, and the rest goes with its container', async function () {
    const image = {type: 'docker', image: 'grafana/grafana:11'};
    assert.strictEqual(text_of(await said_of('keep', image)), 'nothing: what it writes goes when its container is made again');
    const volumes = ['/srv/grafana:/var/lib/grafana', '/srv/logs:/var/log/grafana'];
    assert.strictEqual(text_of(await said_of('keep', Object.assign({volumes}, image))), '/var/lib/grafana, /var/log/grafana · all else goes when its container is made again');
});

// A folder given among its variables is mounted, and the row went on saying that nothing stays
test('what a container keeps has the folders it is given among it, and a program on its machine has its own', async function () {
    const folders = [{path: null, env: 'FILES_DIR'}, {path: '/srv/photos', env: 'PHOTOS_DIR'}];
    const cases = [
        [{type: 'docker', image: 'grafana/grafana:11', folders: folders.slice(0, 1)}, '/data/files · all else goes when its container is made again'],
        [{type: 'docker', image: 'grafana/grafana:11', volumes: ['/srv/grafana:/var/lib/grafana'], folders}, '/var/lib/grafana, /data/files, /data/files-2 · all else goes when its container is made again'],
        [{type: 'shell', command: 'node server.js', cwd: '/srv/notes', image: 'node:26-alpine', folders}, '/srv/notes · keeps /data/files, /data/files-2'],
        [{type: 'shell', command: 'node server.js', cwd: '/srv/notes', folders}, '/srv/notes'],
    ];
    for (const [service, said] of cases) {
        assert.strictEqual(text_of(await said_of('keep', service)), said);
        const inside = folder_env_inside(Object.assign({name: 'notes'}, service)).volumes.map(v => v.target);
        assert.ok((service.image === undefined) || inside.every(v => said.includes(v)), 'where serviceman mounts them');
    }
});

test('what a program keeps is its folder, and what of it does not last is said', async function () {
    const cases = [
        [{command: 'node server.js', cwd: '/srv/notes'}, '/srv/notes'],
        [{command: 'bin/run', cwd: '/srv/notes'}, '/srv/notes · data/ stays through a new version'],
        [{command: 'bin/run', cwd: '/srv/notes', image: 'node:26-alpine', volumes: ['/srv/cache:/cache']}, '/srv/notes · data/ stays through a new version · keeps /cache'],
        [{command: 'node server.js', lifecycle: {install: 'npm install notes'}}, 'services/notes, in its agent\'s folder · emptied when it installs itself again'],
        [{command: 'node server.js', lifecycle: {install: 'npm install notes', update: 'npm update'}}, 'services/notes, in its agent\'s folder'],
    ];
    for (const [service, said] of cases) {
        assert.strictEqual(text_of(await said_of('keep', Object.assign({type: 'shell'}, service))), said);
    }
});

test('when a service runs is said by its policy, the config\'s own where it has none', async function () {
    const image = {type: 'docker', image: 'grafana/grafana:11', publish: {port: 3000}};
    const cases = [
        [{}, 'at the first request · sleeps after 10m without one · started again when it crashes'],
        [{stop_after_idle: '2h', restart: 'always'}, 'at the first request · sleeps after 2h without one · started again whenever it stops'],
        [{stop_after_idle: false, restart: 'never'}, 'at the first request · never sleeps · stays stopped when it stops'],
        [{start: 'always'}, 'with serviceman, and runs all the time · started again when it crashes'],
        [{request_timeout: '5m'}, 'at the first request · sleeps after 10m without one · started again when it crashes · a request waits 5m'],
        [{request_timeout: false}, 'at the first request · sleeps after 10m without one · started again when it crashes · a request waits for as long as it takes'],
    ];
    for (const [policy, said] of cases) {
        assert.strictEqual(text_of(await said_of('policy', Object.assign({policy}, image))), said);
    }

    // With no port there is no request to start it
    assert.strictEqual(text_of(await said_of('policy', {type: 'shell', command: 'node worker.js'})), 'with serviceman, and runs all the time · started again when it crashes');
});

// "this host, where serviceman runs" was said of 192.0.2.10
test('where a service is says its tag until a start picks a machine, and what already runs is on none', async function () {
    assert.strictEqual(text_of(await said_of('where', {type: 'docker', image: 'ollama/ollama', remotes: ['#gpu']})), 'any with the tag #gpu');
    assert.strictEqual(text_of(await said_of('where', {type: 'shell', command: 'node worker.js', remotes: ['#gpu', '#eu']})), 'any with the tag #gpu, then #eu');
    assert.strictEqual(text_of(await said_of('where', {type: 'external', upstream: 'http://192.0.2.10:9000'})), 'reached from the one serviceman runs on');
});

test('a row with no sentence of its own has none', async function () {
    for (const id of ['name', 'where', 'address', 'ports', 'scale']) {
        assert.strictEqual(await said_of(id, {type: 'docker', image: 'grafana/grafana:11'}), null, id);
    }
});

// Asked before a file box opens: what of the app is lost is read first
test('a new version of an app folder says what it takes the place of, and takes a folder or a zip', async function (t) {
    const page = await drawn_open(t, await public_of('service_version'), {view: {name: 'notes', type: 'shell', app_folder: '/srv/notes'}});
    assert.ok(page.text().includes('goes in the place of all it has but data/, as soon as it is picked; it is down meanwhile.'));
    assert.deepStrictEqual(page.buttons(), ['A folder…', 'A zip…', 'from a script', 'Cancel']);
    const [folder, file] = page.elements('input');
    assert.strictEqual('webkitdirectory' in folder.props, true);
    assert.strictEqual(file.props.accept, '.zip,application/zip');
});

test('a new version of a page of files takes a page too, and offers no script', async function (t) {
    const page = await drawn_open(t, await public_of('service_version'), {view: {name: 'site', type: 'files', app_folder: null}});
    assert.ok(page.text().includes('goes in the place of every file it has, as soon as it is picked.'));
    assert.deepStrictEqual(page.buttons(), ['A folder…', 'A zip or a page…', 'Cancel']);
    assert.strictEqual(page.elements('input')[1].props.accept, '.zip,application/zip,.html,.htm,text/html');
});

test('each button of a new version opens its own box, and what is picked is told', async function (t) {
    const page = await drawn_open(t, await public_of('service_version'), {view: {name: 'notes', type: 'shell', app_folder: '/srv/notes'}});
    const boxes = page.elements('input');
    await page.press('A folder…');
    await page.press('A zip…');
    assert.deepStrictEqual(page.clicked.map(v => boxes.findIndex(vv => (vv.el === v))), [0, 1]);
    assert.deepStrictEqual(page.emitted, [], 'nothing is sent before something is picked');
    const event = {target: {files: [{name: 'notes.zip'}]}};
    for (const box of boxes) {
        box.props.onChange(event);
    }
    await page.press('Cancel');
    assert.deepStrictEqual(page.emitted, [['picked', event], ['picked', event], ['cancel']]);
});

test('while one is on its way no other version is picked, and it can still be left', async function (t) {
    const page = await drawn_open(t, await public_of('service_version'), {view: {name: 'notes', type: 'shell', app_folder: '/srv/notes'}, busy: true});
    assert.deepStrictEqual(page.elements('button').filter(v => v.props.disabled).map(text_in), ['A folder…', 'A zip…']);
});

test('from a script shows the line that sends a version', async function (t) {
    const before = globalThis.fetch;
    globalThis.fetch = async function () {
        return {ok: true, status: 200, json: async () => ({tokens: []})};
    };
    globalThis.window = {location: {origin: 'http://serviceman.localhost:3001'}};
    t.after(function () {
        globalThis.fetch = before;
        delete globalThis.window;
    });
    const page = await drawn_open(t, await public_of('service_version'), {view: {name: 'notes', type: 'shell', app_folder: '/srv/notes', remotes: ['vps1']}});
    assert.strictEqual(page.text().includes('curl'), false);
    await page.press('from a script');
    assert.ok(page.text().includes('curl -T notes.zip -H "Authorization: Bearer $TOKEN" http://serviceman.localhost:3001/api/v1/services/notes/zip'), page.text());
    await page.press('from a script');
    assert.strictEqual(page.text().includes('curl'), false);
});

test('the bar has how a thing stands, its tabs with the open one marked, and what can be done to it', async function () {
    const bar_item = await public_of('bar_item');
    const drawn = {};
    const props = {name: 'notes', state: {tone: 'run', text: 'running · 2d', title: 'running · 2d 4h'}, says: 'App folder on laptop', tabs: TABS, tab: 'logs'};
    const under = await renderToString(createSSRApp({render: () => h(bar_item, props, {default: () => h('button', 'Restart')})}), drawn);
    const head = drawn.teleports;
    assert.strictEqual(under.includes('Restart'), false, 'nothing of it stands in the page under the head');
    assert.match(head['#head-state'], /<span class="st-pill run" title="running · 2d 4h">/);
    assert.match(head['#head-acts'], /<button>Restart<\/button>/);
    assert.match(head['#head-says'], /<p class="page-head-says" title="App folder on laptop">.*App folder on laptop/);
    const tabs = Array.from(head['#head-tabs'].matchAll(/<button type="button" class="([^"]*)"([^>]*)>.*?<\/svg>([^<]*)(?:<!--.*?-->)*<\/button>/g));
    assert.deepStrictEqual(tabs.map(v => [v[3], v[1], v[2].trim()]), [['Overview', 'tab', ''], ['Logs', 'on tab', 'aria-current="page"']]);
    assert.ok(head['#head-tabs'].includes('<path d="M4 8h16"/>'));
});

test('a tab pressed in the bar is told by its key', async function (t) {
    const bar_item = await public_of('bar_item');

    // A click anywhere on the page puts More away
    globalThis.document = {addEventListener: function () {}, removeEventListener: function () {}};

    // The line under the open tab is measured in a browser alone
    const components = Object.assign({}, bar_item.components, {ink: {props: ['mark'], render: () => null}});
    const page = await drawn_open(t, Object.assign({}, bar_item, {components}), {name: 'notes', state: {tone: 'idle', text: 'asleep'}, tabs: TABS, tab: 'overview'});
    t.after(function () {
        delete globalThis.document;
    });
    await page.press('Logs');
    await page.press('Overview');
    assert.deepStrictEqual(page.emitted, [['tab', 'logs'], ['tab', 'overview']]);
});

async function public_of(name)
{
    return (await import(path.join(PUBLIC, `${name}.js`))).default;
}

// A row's sentence for a service as the config has it, read into the form's fields by the form
// itself; here is the machine serviceman is on
async function said_of(id, service, here = '')
{
    const form_from_service = await component_from_file('service_form.js', 'form_from_service');
    const service_keeps_said = await public_of('service_keeps_said');
    const service_row_said = await public_of('service_row_said');
    const model = form_from_service(Object.assign({name: 'notes'}, service), undefined);
    return service_row_said(id, model, {given: GIVEN, keeps: service_keeps_said(model, null, 'notes'), here, folders: (service.folders || []).length});
}

function text_of(said)
{
    return said.map(v => v.text).join('');
}

// A component as vue has it drawn, with nothing on a screen: its elements, by their tag, and its
// buttons to press
//
//     clicked    the elements clicked by the component itself, as one that opens a file box is
//     emitted    what it told its parent, in order
async function drawn_open(t, component, props)
{
    const clicked = [];
    const emitted = [];
    const listeners = {};
    for (const name of component.emits) {
        listeners[`on${name[0].toUpperCase()}${name.slice(1)}`] = function (...args) {
            emitted.push([name, ...args]);
        };
    }
    function node_make() {
        const out = {parent: null, nodes: []};
        out.click = function () {
            clicked.push(out);
        };
        return out;
    }
    function node_remove(node) {
        if (node.parent !== null) {
            node.parent.nodes.splice(node.parent.nodes.indexOf(node), 1);
            node.parent = null;
        }
    }
    const {createApp} = createRenderer({
        createComment: node_make,
        createElement: node_make,
        createText: node_make,
        insert: function (node, parent, before = null) {
            node_remove(node);
            parent.nodes.splice((before === null) ? parent.nodes.length : parent.nodes.indexOf(before), 0, node);
            node.parent = parent;
        },
        nextSibling: v => v.parent.nodes[v.parent.nodes.indexOf(v) + 1] || null,
        parentNode: v => v.parent,
        patchProp: function () {},
        querySelector: node_make,
        remove: node_remove,
        setElementText: function () {},
        setText: function () {},
    });
    const app = createApp({render: () => h(component, Object.assign({}, props, listeners))});
    app.mount(node_make());
    t.after(() => app.unmount());
    await nextTick();

    function elements(tag) {
        return parts_of(app._instance.subTree).filter(v => (v.type === tag));
    }
    return {
        clicked,
        emitted,
        elements,
        buttons: () => elements('button').map(text_in),
        text: () => text_in(app._instance.subTree),
        press: async function (name) {
            elements('button').find(v => (text_in(v) === name)).props.onClick({});
            await timers.setImmediate();
        },
    };
}

// A piece of what vue has drawn with all that stands in it, the components in it included
function parts_of(part)
{
    if (part.component !== null) {
        return parts_of(part.component.subTree);
    }
    return [part, ...(Array.isArray(part.children) ? part.children.flatMap(parts_of) : [])];
}

// The words of a piece; what is not shown leaves a comment, and no words
function text_in(part)
{
    return parts_of(part).filter(v => (v.type !== Comment)).map(v => v.children).filter(v => (typeof v === 'string')).join(' ').replace(/\s+/g, ' ').trim();
}
