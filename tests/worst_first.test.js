const assert = require('assert');
const path = require('path');
const test = require('node:test');
const worst_first = require('../src/main/src/helpers/worst_first');

const PUBLIC = path.join(__dirname, '..', 'src', 'main', 'public');

// A machine was off and a printer gave no answer, and the bar on every page spoke of updates that
// had waited for a week: the oldest came first, not the worst
test('what does not work now is the first problem said, then what works and wants mending', function () {
    const found = [
        problem('vulnerability_fix:server', 'vulnerability', 1),
        problem('tailnet_cert', 'tailnet', 2),
        problem('logline_waiting:vps1', 'logline', 3, 'warn'),
        problem('service_silent:printer:1', 'service', 5),
        problem('remote_offline:vps2', 'remote', 4),
        problem('container_down:server:loki', 'container', 6),
        problem('vulnerability_new:vps1', 'vulnerability', 0),
    ];
    assert.deepStrictEqual(worst_first(found).map(v => v.key), [
        'remote_offline:vps2',
        'service_silent:printer:1',
        'container_down:server:loki',
        'logline_waiting:vps1',
        'vulnerability_new:vps1',
        'vulnerability_fix:server',
        'tailnet_cert',
    ]);
    assert.strictEqual(found[0].key, 'vulnerability_fix:server', 'the list it is given stays as it is');
});

// "1 failed" beside Services, with four that nobody could reach
test('Services on Home counts every one that needs you, as Services does', async function () {
    const services_tally_of = (await import(path.join(PUBLIC, 'services_tally_of.js'))).default;
    const remotes = [{name: 'laptop', phase: 'offline', left_at: null}, {name: 'server', phase: 'online', left_at: null}];
    const git = service('git', {});
    assert.deepStrictEqual(services_tally_of([git], remotes), {text: '1', state: 'muted', title: ''});
    assert.deepStrictEqual(services_tally_of([], remotes), {text: '0', state: 'muted', title: ''});
    const down = [git, service('reports', {phase: 'failed', error: 'exited'}), service('tasks', {phase: 'stopped', remotes: ['laptop']}), service('docs', {phase: 'stopped'})];
    assert.deepStrictEqual(services_tally_of(down, remotes), {text: '2 not working', state: 'bad', title: '2 of 4 not working'});
});

function problem(key, kind, since, level)
{
    return {key, kind, level: (level === undefined) ? 'bad' : level, since};
}

function service(name, more)
{
    return Object.assign({name, title: null, type: 'docker', phase: 'running', doing: null, error: null, gave_up: false, remotes: ['server'], policy: {start: 'on_demand'}, instances: []}, more);
}
