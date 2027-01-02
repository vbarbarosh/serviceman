const assert = require('assert');
const component_live = require('../../data_browser/tests/component_live');
const node_module = require('module');
const path = require('path');
const test = require('node:test');
const url = require('url');
const {createSSRApp} = require('vue');
const {renderToString} = require('vue/server-renderer');

const PUBLIC = path.join(__dirname, '..', '..', '..', 'src', 'main', 'public');
const UI = url.pathToFileURL(path.join(__dirname, '..', 'ui')).href;
const NOTHING = 'data:text/javascript,export default {}';

// The page imports the host's helpers from its own base, '../../page_under.js', which a browser
// reads at the page's root: here, from serviceman's page. The two modules it opens a container's
// files and shell with are not opened here
node_module.registerHooks({
    resolve: function (specifier, context, next) {
        if (/^(file_manager|terminal)\//.test(specifier)) {
            return {url: NOTHING, format: 'module', shortCircuit: true};
        }
        if (specifier.startsWith('../../') && (context.parentURL !== undefined) && context.parentURL.startsWith(UI)) {
            return next(url.pathToFileURL(path.join(PUBLIC, specifier.slice('../../'.length))).href, context);
        }
        return next(specifier, context);
    },
});

// Update on a project: its steps and lines are on a page of their own, /docker/run. Left while it
// goes, the action is said in the tab's head, with the way back; over and left, it is put away
test('a long action has a page of its own, and goes on when the page is left', async function (t) {
    const {page, page_under, host} = await docker_live(t, {});
    const over = page.vm.project_act('notes', 'update');
    assert.deepStrictEqual([page_under.at, page_under.name_of(['run'])], [['run'], 'notes · update']);
    await settled();
    assert.deepStrictEqual(host.asks.filter(v => v.startsWith('POST')), ['POST /b/projects/notes/update']);
    host.say('/s/new', {step: 1, steps: 2, name: 'pull'}, {text: '$ docker compose pull'});
    await settled();
    assert.match(page.vm.run_said, /^step 1 of 2: pull · \d+s$/);
    assert.deepStrictEqual([page.vm.run.lines, page.vm.running_now], [['$ docker compose pull'], true]);

    page.vm.click_back_to_docker();
    await settled();
    assert.deepStrictEqual([page_under.at, page.vm.run.phase], [[], 'running'], 'it goes on');
    host.say('/s/new', {end: 'done', said: 'notes: pull, then up -d'});
    host.end('/s/new');
    await over;
    assert.match(page.vm.run_said, /^notes: pull, then up -d · \d+s$/, 'its end is said in the head until it is looked at');

    page.vm.run_open();
    await settled();
    assert.deepStrictEqual(page_under.at, ['run']);
    page.vm.click_back_to_docker();
    await settled();
    assert.deepStrictEqual([page_under.at, page.vm.run], [[], null]);
});

// /docker/run by its address: a reload, a link kept
test('the page of a run by its address has the one under way, or the last one over', async function (t) {
    const ended = {id: 'a', url: '/s/a', title: 'notes · update', started_at: 1000, ended_at: 66000};
    const going = {id: 'b', url: '/s/b', title: 'pull nginx:1', started_at: Date.now() - 5000, ended_at: null};
    const both = await docker_live(t, {at: ['run'], streams: [going, ended]});
    await settled();
    assert.deepStrictEqual([both.page.vm.run.title, both.page.vm.run_none_said], ['pull nginx:1', '']);
    both.close();

    const last = await docker_live(t, {at: ['run'], streams: [ended]});
    last.host.say('/s/a', {text: 'done with it'}, {end: 'failed', said: 'up -d answered 1'});
    last.host.end('/s/a');
    await settled();
    assert.deepStrictEqual([last.page.vm.run.title, last.page.vm.run.phase, last.page.vm.run.lines], ['notes · update', 'failed', ['done with it']]);
    assert.strictEqual(last.page.vm.run_said, 'up -d answered 1 · 1m 05s', 'as long as it took, not until now');
    last.close();

    const none = await docker_live(t, {at: ['run'], streams: []});
    await settled();
    assert.deepStrictEqual([none.page.vm.run, none.page.vm.run_looked, none.page.vm.run_none_said], [null, true, 'Nothing running']);
    none.close();
});

// On the list one over is nothing to say; one still going is, and no page opens by itself
test('the tab\'s head says a run found still going, and not one over', async function (t) {
    const ended = {id: 'a', url: '/s/a', title: 'notes · update', started_at: 1000, ended_at: 66000};
    const quiet = await docker_live(t, {streams: [ended]});
    await settled();
    assert.strictEqual(quiet.page.vm.run, null);
    quiet.close();

    const loud = await docker_live(t, {streams: [ended, Object.assign({}, ended, {id: 'b', url: '/s/b', ended_at: null})]});
    await settled();
    assert.deepStrictEqual([loud.page.vm.run.phase, loud.page_under.at], ['running', []]);
    loud.close();
});

// /docker/free/notes: what it takes away by the last count, then the run in the question's place,
// so a Back leads to the list and not to the question again
test('Free space asks on a page of its own, and its run takes the page\'s place', async function (t) {
    const disk = {projects: [{project: 'notes', total: 5000, parts: {image: 3000, old: 700, written: 40, logs: 8, volumes: 0, folder: 0}, images: [], old: [{id: 'i1', name: 'notes:1', size: 700, shared: []}], volumes: [], dir: '/srv/notes', unread: 0}], totals: {}, volumes: {}, containers: {}, missing: {logs: null, folders: null}};
    const {page, page_under, host} = await docker_live(t, {disk});
    await settled();
    page.vm.click_free_space('notes');
    await settled();
    assert.deepStrictEqual([page_under.at, page.vm.free_title, page.vm.tab], [['free', 'notes'], 'Free space: notes', 'containers']);
    assert.deepStrictEqual(['containers', 'old', 'all'].map(page.vm.freeing_size), ['48B', '700B', '748B']);
    assert.strictEqual(page.vm.free_old_said, '1 unused version');

    page.vm.click_free_space_no();
    assert.deepStrictEqual(page_under.at, []);
    page.vm.click_free_space('notes');
    page.vm.click_free_space_yes();
    assert.deepStrictEqual([page_under.at, page_under.replaces], [['run'], true]);
    await settled();
    assert.deepStrictEqual(host.asks.filter(v => v.startsWith('POST')), ['POST /b/projects/notes/free']);
    host.end('/s/new');
});

test('Free space says why it cannot be asked, or what is not known yet', async function (t) {
    const {page, page_under} = await docker_live(t, {at: ['free', 'notes'], streams: [{id: 'b', url: '/s/b', title: 'other · update', started_at: 1000, ended_at: null}]});
    await settled();
    assert.strictEqual(page.vm.free_waits, 'Waiting for other · update');
    assert.deepStrictEqual([page.vm.freeing_size('all'), page.vm.free_old_said], ['Calculating…', 'Unused versions']);
    page.vm.run = null;
    page.props.offline = true;
    await settled();
    assert.strictEqual(page.vm.free_waits, 'Offline');

    // A project that is not here, and one that is run from no folder known, have nothing to free
    for (const step of ['gone', 'folderless']) {
        page_under.back_to(['free', step]);
        assert.strictEqual(page.vm.freeing, null, step);
    }
});

// Files and Shell went as a container stopped, and Start came where Files was
test('a container has the same buttons whatever state it is in, what cannot be pressed now disabled', async function () {
    const stopped = Object.assign(container('b', null, null), {state: 'exited'});
    assert.deepStrictEqual(await acts_of([container('a', null, null), stopped, Object.assign(container('c', null, null), {state: 'exited', own: true})]), [
        ['Files', 'Shell', 'Stop', 'Restart', 'Remove… - Running'],
        ['Files - Not running', 'Shell - Not running', 'Start', 'Restart - Not running', 'Remove…'],
        ['Files - Not running', 'Shell - Not running'],
    ]);
});

// The tab of one remote, alive, at this address under it. Its host answers with two projects and
// a container of none; `disk` is the count, never answered without one; `streams` are the runs it
// keeps, each read as far as host.say has said it
async function docker_live(t, {at, disk, streams})
{
    const page_under = (await import(url.pathToFileURL(path.join(PUBLIC, 'page_under.js')).href)).default;
    const docker = (await import('../ui/docker.js')).default;
    const host = host_make({disk, streams: streams || []});
    globalThis.fetch = host.fetch;
    page_under.back_to(at || []);
    const page = component_live(docker, {base: '/b', offline: false, theme: 'dark', streams: '/s'});
    function close() {
        page.close();
        host.close();
        page_under.back_to([]);
    }
    t.after(close);
    return {page, page_under, host, close};
}

function host_make({disk, streams})
{
    const asks = [];
    const open = {};
    const lists = {
        containers: [container('notes_web_1', 'notes', '/srv/notes'), container('notes_db_1', 'notes', '/srv/notes'), container('a_1', 'folderless', null), container('alone', null, null)],
        images: [],
        volumes: [],
        networks: [],
    };

    // A stream read is held open until it is ended here, with what was said of it before
    function room(address) {
        if (open[address] === undefined) {
            const made = {is_over: false};
            made.stream = new ReadableStream({
                start: function (controller) {
                    made.controller = controller;
                },
            });
            open[address] = made;
        }
        return open[address];
    }
    function end(address) {
        const read = room(address);
        if (read.is_over === false) {
            read.is_over = true;
            read.controller.close();
        }
    }
    return {
        asks,
        say: function (address, ...items) {
            room(address).controller.enqueue(new TextEncoder().encode(items.map(v => `${JSON.stringify(v)}\n`).join('')));
        },
        end,
        close: function () {
            for (const address of Object.keys(open)) {
                end(address);
            }
        },
        fetch: async function (address, options) {
            const method = (options.method === undefined) ? 'GET' : options.method;
            const asked = new URL(address, 'http://page').pathname;
            asks.push(`${method} ${asked}`);
            if (method === 'POST') {
                return Response.json({stream: 'new', url: '/s/new'}, {status: 202});
            }
            if (asked === '/s') {
                return Response.json({items: streams});
            }
            if (asked.startsWith('/s/')) {
                return new Response(room(asked).stream);
            }
            if (asked === '/b/disk') {
                return (disk === undefined) ? new Promise(function () {}) : Response.json(disk);
            }
            return Response.json({items: lists[asked.slice('/b/'.length)]});
        },
    };
}

// Each container's buttons by their words, a disabled one with a dash and why after it
async function acts_of(containers)
{
    const docker = (await import('../ui/docker.js')).default;
    const rows = {props: ['items'], template: '<ul><li v-for="item of items" :key="item.id"><slot name="actions" :item="item" :ask="() => {}"/></li></ul>'};
    const page = Object.assign({}, docker, {
        components: Object.assign({}, docker.components, {'items-view': rows}),
        data: function () {
            return Object.assign(docker.data.call(this), {containers});
        },
    });
    const html = await renderToString(createSSRApp(page, {base: '/b', offline: false, theme: 'dark', streams: '/s', files_base: () => '/files', shell_url: () => '/shell'}));
    return Array.from(html.matchAll(/<li>(.*?)<\/li>/gs), v => Array.from(v[1].matchAll(/<button\b([^>]*)>([^<]*)<\/button>/g), vv => `${vv[2]}${/ disabled/.test(vv[1]) ? ` - ${/ title="([^"]*)"/.exec(vv[1])[1]}` : ''}`));
}

function container(name, project, dir)
{
    return {id: `id-${name}`, name, project, service: null, dir, image: 'notes:2', ports: [], state: 'running', status: 'Up 2 minutes', created_ms: 0};
}

// What was asked is answered, and the page has said so
function settled()
{
    return new Promise(function (resolve) {
        setTimeout(resolve, 20);
    });
}
