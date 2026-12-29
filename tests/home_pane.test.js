const assert = require('assert');
const path = require('path');
const test = require('node:test');

const PUBLIC = path.join(__dirname, '..', 'src', 'main', 'public');
// 10:20 of a day, by the clock of whoever runs the tests, as the page says it
const AT_10_20 = new Date(2026, 10, 20, 10, 20).getTime();
const NOON = new Date(2026, 10, 20, 12, 0).getTime();
const NOON_NEXT_DAY = new Date(2026, 10, 21, 12, 0).getTime();
const GB = 1024*1024*1024;

test('Home lists every page once, in the order of its groups, and says nothing where there is none', async function () {
    const {default: categories} = await import(path.join(PUBLIC, 'categories.js'));
    const tallies = {services: {text: '1 failed', state: 'bad', title: '1 of 3 failed'}, doors: {text: '0', state: 'muted', title: ''}, secrets: {text: '9', state: 'muted', title: ''}};
    const {groups} = await home_of(state_of({}), tallies);
    assert.deepStrictEqual(groups.flatMap(v => v.items.map(vv => vv.key)), categories.map(v => v.key));
    assert.strictEqual(new Set(groups.map(v => v.name)).size, groups.length, 'a group stands once');
    const said = Object.fromEntries(groups.flatMap(v => v.items.map(vv => [vv.key, vv.tally.text])));
    assert.strictEqual(said.services, '1 failed');
    assert.strictEqual(said.secrets, '9');
    assert.strictEqual(said.doors, '', 'no zero');
    assert.strictEqual(said.map, '', 'a page with no count says none');
});

// The machines first, and right under them what runs on them
test('the list of pages begins with Remotes, and Services is under it', async function () {
    const {groups} = await home_of(state_of({}), {});
    assert.deepStrictEqual(groups[0].items.map(v => v.name), ['Remotes', 'Services', 'Databases', 'Boards']);
});

// A name opens the service's page, an address opens the app
test('a service on Home: its name to its page, its address to the app', async function () {
    const {cards} = await home_of(state_of({services: [service('git', {title: 'Gitea', hosts: ['git.localhost']}), service('job', {phase: 'stopped'})]}));
    const [git, job] = cards[0].cells;
    assert.deepStrictEqual([git.text, git.path, git.line, git.url, git.letter, git.dot, git.tone], ['Gitea', '/services/git', 'git.localhost', 'http://git.localhost:3000/', 'G', 'running', '']);
    assert.strictEqual(git.title, 'Gitea\nrunning · Docker image on vps1');
    assert.deepStrictEqual([job.text, job.line, job.url, job.dot, job.tone], ['job', 'no address', '', 'stopped', '']);
});

// What does not work is the first thing seen in its card, and says why where its address was
test('trouble comes first as Home opens, with its reason in place of the address', async function () {
    const {cards} = await home_of(state_of({
        services: [
            service('atlas', {hosts: ['atlas.localhost']}),
            service('speech', {hosts: ['speech.localhost'], phase: 'starting', doing: 'starting', progress_text: 'loading the model, 62%'}),
            service('zeta', {hosts: ['zeta.localhost'], phase: 'failed', error: 'exited with code 1'}),
            service('photos', {hosts: ['photos.localhost'], remotes: ['server']}),
        ],
        remotes: [remote('laptop'), remote('server', {phase: 'offline', left_at: AT_10_20}), remote('vps1')],
    }));
    assert.deepStrictEqual(cards[0].cells.map(v => [v.name, v.tone, v.dot, v.line, v.url]), [
        ['photos', 'bad', 'failed', 'machine offline since 10:20', ''],
        ['zeta', 'bad', 'failed', 'exited with code 1', ''],
        ['atlas', '', 'running', 'atlas.localhost', 'http://atlas.localhost:3000/'],
        ['speech', 'warn', 'starting', 'loading the model, 62%', ''],
    ]);
    assert.deepStrictEqual(cards[1].cells.map(v => [v.name, v.tone, v.light, v.line]), [
        ['server', 'bad', 'dark', 'offline since 10:20'],
        ['laptop', '', 'green', 'Title of laptop'],
        ['vps1', '', 'green', 'Title of vps1'],
    ]);
});

// An hour alone is read as an hour of today
test('a machine gone before today says the day too, and so does a service on it', async function () {
    const state = state_of({services: [service('photos', {remotes: ['server']})], remotes: [remote('server', {phase: 'offline', left_at: AT_10_20})]});
    const {cards} = await home_of(Object.assign(state, {now: NOON_NEXT_DAY}));
    assert.deepStrictEqual(cards.map(v => v.cells[0].line), ['machine offline since 20 Nov 10:20', 'offline since 20 Nov 10:20']);
});

// A machine is often away for a few seconds: a cell that went first with it, and came back after,
// would move every other one under the pointer
test('what breaks while Home is open turns red where it stands, and nothing moves', async function () {
    const services = [service('atlas'), service('photos', {remotes: ['server']}), service('zeta')];
    const home = await home_of(state_of({services, remotes: [remote('laptop'), remote('server')]}));
    const names = home.cards.map(v => v.cells.map(vv => vv.name));
    const later = home.at(state_of({services: [service('new'), ...services.slice(0, 2), service('zeta', {phase: 'failed', error: 'exited with code 1'})], remotes: [remote('laptop'), remote('server', {phase: 'offline', left_at: AT_10_20})]}));
    assert.deepStrictEqual(names, [['atlas', 'photos', 'zeta'], ['laptop', 'server']]);
    assert.deepStrictEqual(later.map(v => v.cells.map(vv => [vv.name, vv.tone])), [[['atlas', ''], ['photos', 'bad'], ['zeta', 'bad'], ['new', '']], [['laptop', ''], ['server', 'bad']]], 'one made since comes last');
});

// A machine is red for what is wrong with itself; a service that failed on it is red in its own cell
test('a machine on Home is red for its own checks, orange while it does not answer', async function () {
    const {cards} = await home_of(state_of({
        remotes: [remote('laptop', {unanswered: {ms: 12000, heard_ms: 900, method: 'docker.list', carrying: null}}), remote('desktop'), remote('vps1', {title: null})],
        checks: {desktop: [{key: 'link', label: 'Link', state: 'ok', text: 'online'}, {key: 'disk', label: 'Disk', state: 'bad', text: '1.2 GB free'}], vps1: [{key: 'updates', label: 'Updates', state: 'warn', text: '14 waiting'}]},
        services: [service('zeta', {phase: 'failed', error: 'exited with code 1'})],
    }));
    const cells = Object.fromEntries(cards[1].cells.map(v => [v.name, v]));
    assert.deepStrictEqual([cells.desktop.tone, cells.desktop.light, cells.desktop.line], ['bad', 'red', 'Disk: 1.2 GB free']);
    assert.deepStrictEqual([cells.laptop.tone, cells.laptop.light], ['warn', 'amber']);
    assert.match(cells.laptop.line, /^Not answering for 12s/);
    assert.deepStrictEqual([cells.vps1.tone, cells.vps1.light, cells.vps1.line], ['', 'green', 'Debian 12'], 'a warning is Health\'s, and a machine with no title says its system');
});

// How full each machine is, seen with no click and with no wall of numbers
test('a machine on Home shows how much of its CPU, memory and disk is taken, and says only a high one', async function () {
    const busy = {cpu_busy: 0.97, mem: {total: 8*GB, free: 1.2*GB}, disks: {count: 2, total: 100*GB, used: 40*GB}};
    const silent = {cpu_busy: null, load: null, mem: {total: 8*GB, free: null}};
    const {cards} = await home_of(state_of({
        services: [service('atlas')],
        remotes: [remote('server', {machine: machine(busy)}), remote('laptop', {machine: machine(silent)}), remote('new', {machine: null}), remote('vps1', {phase: 'offline', left_at: AT_10_20})],
    }));
    const cells = Object.fromEntries(cards[1].cells.map(v => [v.name, v]));
    assert.deepStrictEqual(cells.server.levels.map(v => [v.label, v.percent, v.level]), [['CPU', 97, 'full'], ['Memory', 85, 'filling'], ['Disk', 40, '']]);
    assert.strictEqual(cells.server.levels_said, 'CPU: 97% busy of 4 cores · load 0.90\nMemory: 85%, 6.8GB of 8.0GB used\nDisk: 40%, 40.0GB of 100GB used · 2 disks', 'every number, for who points at them');
    assert.deepStrictEqual(cells.laptop.levels.map(v => v.percent), [null, null, 50], 'a number it does not say keeps its place');
    assert.match(cells.laptop.levels_said, /^CPU: the machine says no number\nMemory: the machine says no number\nDisk: 50%/);
    assert.deepStrictEqual(cells.new.levels.map(v => v.percent), [null, null, null], 'one that has only just come');
    assert.deepStrictEqual(cells.vps1.levels, [], 'one that is away says since when instead');
    assert.deepStrictEqual(cards[0].cells[0].levels, [], 'a service has none');
});

// The line under a machine's name holds one thing at a time that wants a look
test('a high level is said beside the title, two in its place, and trouble is said alone', async function () {
    const hot = {cpu_busy: 0.85};
    const full = {cpu_busy: 0.85, mem: {total: 8*GB, free: 0.4*GB}, disks: {count: 1, total: 100*GB, used: 82*GB}};
    const {cards} = await home_of(state_of({
        remotes: [remote('calm'), remote('hot', {machine: machine(hot)}), remote('full', {machine: machine(full)}), remote('ill', {machine: machine(full)}), remote('mute', {machine: machine(full), unanswered: {ms: 12000, heard_ms: 900, method: 'docker.list', carrying: null}})],
        checks: {ill: [{key: 'disk', label: 'Disk', state: 'bad', text: '1.2 GB free'}]},
    }));
    const said = Object.fromEntries(cards[1].cells.map(v => [v.name, [v.line, ...v.high.map(vv => `${vv.label} ${vv.percent}%`)]]));
    assert.deepStrictEqual(said.calm, ['Title of calm']);
    assert.deepStrictEqual(said.hot, ['Title of hot', 'CPU 85%']);
    assert.deepStrictEqual(said.full, ['', 'Memory 95%', 'CPU 85%'], 'the two highest, for a third has no room');
    assert.deepStrictEqual(said.ill, ['Disk: 1.2 GB free']);
    assert.strictEqual(said.mute.length, 1);
    assert.match(said.mute[0], /^Not answering for 12s/);
});

test('a large fleet: a card holds its first cells, by name as a person counts, and knows them all', async function () {
    const services = Array.from({length: 200}, (v, i) => service(`app-${i + 1}`));
    const {cards} = await home_of(state_of({services, remotes: Array.from({length: 30}, (v, i) => remote(`m${i + 1}`))}));
    assert.deepStrictEqual([cards[0].total, cards[0].cells.length, cards[1].total, cards[1].cells.length], [200, 40, 30, 24]);
    assert.deepStrictEqual(cards[0].cells.slice(0, 3).map(v => v.name), ['app-1', 'app-2', 'app-3']);
    assert.strictEqual(cards[0].cells[9].name, 'app-10');
});

// Red in a cell and "all well" beside Health would be two answers on one page
test('Health on Home says the problems of the bar, else what is red there, else what to look at', async function () {
    const health_tally_of = (await import(path.join(PUBLIC, 'health_tally_of.js'))).default;
    function said(problems, counts) {
        const {state, text} = health_tally_of(problems, {counts: Object.assign({bad: 0, warn: 0, none: 0, ok: 38}, counts)});
        return [state, text];
    }
    assert.deepStrictEqual(said([{subject: 'server is offline'}], {bad: 2, warn: 1}), ['bad', '1 problem']);
    assert.deepStrictEqual(said([], {bad: 1, warn: 3}), ['bad', '1 not working']);
    assert.deepStrictEqual(said([], {warn: 3}), ['warn', '3 to look at']);
    assert.deepStrictEqual(said([], {}), ['muted', 'all well']);
    assert.deepStrictEqual(said([], {ok: 0}), ['muted', '']);
    assert.strictEqual(health_tally_of([], undefined).text, '', 'a serviceman that keeps no Health');
});

test('nothing yet: each card says what one is and makes the first', async function () {
    const {cards} = await home_of(state_of({}));
    assert.deepStrictEqual(cards.map(v => [v.total, v.none, v.make, v.make_text]), [[0, 'No services yet', 'create', 'New service'], [0, 'No machines yet', 'remote_new', 'New remote']]);
});

// Its name under the apps' domain opens on every device of the tailnet; .localhost only here
test('a service opens at its name on the tailnet where that is answered, else at the one here', async function () {
    const service_address = (await import(path.join(PUBLIC, 'service_address.js'))).default;
    const photos = service('photos', {hosts: ['photos.localhost', 'photos.apps.example.com']});
    const here = {listen: {port: 3000}, apps: {domain: 'apps.example.com', dns: null}};
    assert.deepStrictEqual(service_address(photos, here), {host: 'photos.localhost', url: 'http://photos.localhost:3000/'});
    const there = {listen: {port: 80}, apps: {domain: 'apps.example.com', dns: {}}};
    assert.deepStrictEqual(service_address(photos, there), {host: 'photos.apps.example.com', url: 'http://photos.apps.example.com/'});
    assert.deepStrictEqual(service_address(service('pdf', {hosts: ['tools.example.com/pdf']}), {listen: {port: 3000}}), {host: 'tools.example.com/pdf', url: 'http://tools.example.com:3000/pdf'});
    assert.deepStrictEqual(service_address(service('job'), here), {host: '', url: ''});
});

test('what is wrong with a service, in a line; nothing for one that works, sleeps or starts', async function () {
    const service_trouble_said = (await import(path.join(PUBLIC, 'service_trouble_said.js'))).default;
    const remotes = [remote('vps1'), remote('server', {phase: 'offline', left_at: AT_10_20}), remote('new', {phase: 'offline'})];
    function said(name, more) {
        return service_trouble_said(service(name, more), remotes, NOON);
    }
    assert.strictEqual(said('a'), '');
    assert.strictEqual(said('a', {phase: 'stopped'}), '');
    assert.strictEqual(said('a', {phase: 'starting', doing: 'pulling'}), '');
    assert.strictEqual(said('a', {error: 'an old one'}), '', 'it runs again: the error it had is past');
    assert.strictEqual(said('a', {phase: 'failed', error: 'exited with code 1'}), 'exited with code 1');
    assert.strictEqual(said('a', {phase: 'failed', error: 'a: its program ended (code 1) before anything answered'}), 'its program ended (code 1) before anything answered', 'its name stands right above: not said again');
    assert.strictEqual(said('a', {phase: 'failed'}), 'failed');
    assert.strictEqual(said('a', {phase: 'lost'}), 'lost');
    assert.strictEqual(said('a', {phase: 'stopped', gave_up: true, error: 'gave up'}), 'gave up');
    assert.strictEqual(said('a', {phase: 'stopped', error: 'no such image'}), 'no such image');
    assert.strictEqual(said('a', {remotes: ['server'], phase: 'failed', error: 'exited'}), 'machine offline since 10:20', 'its machine is away: what it says of itself is old');
    assert.strictEqual(said('a', {remotes: ['new']}), 'machine offline');
    assert.strictEqual(said('a', {remotes: ['server', 'vps1']}), '', 'one of its machines is there');
    assert.strictEqual(said('a', {type: 'external', remotes: []}), '');
});

// Home opened on this state, as Vue would have it: its groups of pages, its two cards, and
// at(state), the cards once the state has changed under it
async function home_of(state, tallies)
{
    const home_pane = (await import(path.join(PUBLIC, 'home_pane.js'))).default;
    const self = Object.assign({state, tallies: (tallies === undefined) ? {} : tallies}, home_pane.data(), home_pane.methods);
    for (const [name, read] of Object.entries(home_pane.computed)) {
        Object.defineProperty(self, name, {get: read});
    }
    home_pane.created.call(self);
    return {
        groups: self.groups,
        cards: self.cards,
        at: function (later) {
            self.state = later;
            return self.cards;
        },
    };
}

// checks: what Health found on a machine, by its name
function state_of({services = [], remotes = [], checks = {}})
{
    return {
        now: NOON,
        listen: {port: 3000},
        apps: null,
        services,
        remotes,
        health: {areas: [{key: 'machines', rows: remotes.map(v => ({remote: v.name, checks: (checks[v.name] === undefined) ? [] : checks[v.name]}))}, {key: 'services', rows: []}]},
    };
}

function service(name, more)
{
    const {hosts = [], ...rest} = (more === undefined) ? {} : more;
    return Object.assign({name, title: null, type: 'docker', image: 'demo/one', phase: 'running', doing: null, progress_text: null, error: null, gave_up: false, remotes: ['vps1'], instances: [], policy: {start: 'on_demand'}, publish: {hosts}}, rest);
}

function remote(name, more)
{
    return Object.assign({name, title: `Title of ${name}`, phase: 'online', left_at: null, latency_ms: 4, unanswered: null, kind: 'server', work: false, machine: machine()}, more);
}

function machine(more)
{
    return Object.assign({os: 'Debian 12', platform: 'linux', cpu: {count: 4}, cpu_busy: 0.23, load: 0.9, mem: {total: 8*GB, free: 4*GB}, disk: {path: '/', total: 100*GB, free: 50*GB}, disks: null}, more);
}
