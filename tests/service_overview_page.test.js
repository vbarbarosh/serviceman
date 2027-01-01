const app_from_config = require('../src/main/src/helpers/app_from_config');
const assert = require('assert');
const component_from_file = require('./component_from_file');
const config_from_json = require('../src/main/src/helpers/config_from_json');
const os = require('os');
const path = require('path');
const test = require('node:test');
const view_from_service = require('../src/main/src/helpers/view_from_service');
const {createSSRApp} = require('vue');
const {registerHooks} = require('node:module');
const {renderToString} = require('vue/server-renderer');

const PRINTED = ['reading crm.db', '214 customers', 'opening the port', 'Error: listen EADDRINUSE', 'Node.js v24.4.1'];

// file_manager/... is a page's address: its file is in the module's ui folder
registerHooks({
    resolve: (spec, context, next) => next(spec.startsWith('file_manager/') ? path.join(__dirname, '..', 'modules', 'file_manager', 'ui', spec.slice(13)) : spec, context),
});

test('the Overview of a running service has when it ran and no line it printed: its Logs has them', async function () {
    const overview = await drawn('overview', {phase: 'running'}, {phase: 'running'});
    assert.match(overview, / Uptime .* 0 6 12 18 24 $/);
    assert.deepStrictEqual(PRINTED.filter(v => overview.includes(v)), []);
    assert.doesNotMatch(overview, /Latest lines/);

    const logs = await drawn('logs', {phase: 'running'}, {phase: 'running'});
    assert.ok(logs.includes(` Latest lines ${PRINTED.join(' ')} `), logs);
});

// Over the Overview it moved everything under it down, and up again, at every start
test('under the Overview of a failed one the note has its last lines and the way to its Logs', async function () {
    const failed = [{phase: 'failed', failures: 3, gave_up: true}, {phase: 'failed', exit: 'code 1'}];
    const overview = await drawn('overview', ...failed);
    assert.ok(overview.includes(' crm failed exit code 1, 3 failed starts, no more retries '), 'why, beside its state');
    assert.match(overview, / Uptime .* Failed: exit code 1 3 failed starts, no more retries opening the port Error: listen EADDRINUSE Node\.js v24\.4\.1 Logs $/, 'the last thing there');

    // On its Logs they stand every one of them, and are not said twice
    const logs = await drawn('logs', ...failed);
    assert.ok(logs.includes(' crm failed exit code 1, 3 failed starts, no more retries '), 'on every tab');
    assert.ok(logs.includes(` Latest lines ${PRINTED.join(' ')} `), logs);
    assert.strictEqual(logs.split(PRINTED.at(-1)).length, 2, logs);
});

// The words of the page of a program on that tab, as the status has it with `about`, its one copy
// with `copy`; Logline is not set
async function drawn(tab, about, copy)
{
    const config = config_from_json({
        control: {host: 'serviceman.localhost'},
        services: [{name: 'crm', type: 'shell', remote: 'laptop', command: 'bin/run', publish: {host: 'crm.localhost', port: 8080}, policy: {start: 'always'}}],
        remotes: [{name: 'laptop', token: '4'.repeat(32)}],
    }, os.tmpdir());
    const view = view_from_service(app_from_config(config).services[0], 0);
    Object.assign(view, {held: false, move: {going: null, ended: null, left: []}, said: PRINTED}, about, {instances: [Object.assign({}, view.instances[0], copy)]});
    const remotes = [{name: 'laptop', title: null, tags: [], kind: 'laptop', phase: 'online', left_at: null, linked_once: true, machine: null, serviceman_here: false, logline: {logs: 'off', dirs: []}}];
    const state = {services: [view], remotes, listen: {port: 3000}, control: {host: 'serviceman.localhost'}, tailnet: null};
    const app = createSSRApp(await component_from_file('serviceman.js', 'service_page'), {view, state, remotes, tab, port: 3000, logline: null, names: ['crm'], walls: [], theme: 'dark', control: state.control, refused: ''});

    // The bar of files on their way, which only the page's import map finds, is not drawn
    app.config.warnHandler = function () {};
    const html = await renderToString(app);
    return html.replace(/<!--[^]*?-->/g, '').replace(/<[^>]+>/g, ' ').replace(/&#39;/g, '\'').replace(/\s+/g, ' ');
}
