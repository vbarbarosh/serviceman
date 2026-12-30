const assert = require('assert');
const component_drive = require('./component_drive');
const fs = require('fs');
const path = require('path');
const test = require('node:test');
const {createSSRApp} = require('vue');
const {renderToString} = require('vue/server-renderer');

const PUBLIC = path.join(__dirname, '..', 'src', 'main', 'public');
const NOW = Date.parse('2026-10-16T09:00:00Z');

// "4 problems" on the bar, "3 of 29 not working · 4 to look at" on Health and "2 do not answer"
// under it: three answers to one question on one screen
test('how many are wrong has one answer: Health says what Home and the bar say', async function () {
    const [health_pane, health_tally_of] = await imported('health_pane', 'health_tally_of');
    const page = fs.readFileSync(path.join(PUBLIC, 'serviceman.js'), 'utf8');
    assert.ok(page.includes('<health-pane v-else-if="health_open" :state="state" :tally="health_tally" '));
    assert.ok(page.includes(' health: this.health_tally,\n'), 'one value, for Home and for Health');
    function summary_of(state) {
        return component_drive(health_pane, {state, tally: health_tally_of(state.problems, state.health)}).summary;
    }
    function said(problems, counts) {
        return summary_of(health_state(problems, counts)).text;
    }
    const four = ['a', 'b', 'c', 'd'].map(v => problem(v));
    assert.strictEqual(said(four, {bad: 3, warn: 4}), '4 problems');
    assert.strictEqual(said([], {bad: 1, warn: 4}), '1 not working', 'found by one look, a problem after two');
    assert.strictEqual(said([], {warn: 4}), '4 to look at');
    assert.strictEqual(said([], {}), 'all well');
    assert.strictEqual(summary_of(health_state([], {})).state, 'run');
    const nothing = {problems: [], health: {checked_at: NOW, counts: {bad: 0, warn: 0, none: 1, ok: 0}, areas: [{key: 'logline', rows: [row('logline', 'none')]}]}};
    assert.deepStrictEqual(summary_of(nothing), {state: 'muted', text: 'Nothing set up yet'});
});

test('a tile says what is wrong in its table\'s words, and leads to it', async function () {
    const [health_pane] = await imported('health_pane');
    function tiles(machines, services, forwards) {
        const areas = [{key: 'machines', rows: machines}, {key: 'services', rows: services}, {key: 'lines', rows: []}, {key: 'forwards', rows: forwards}];
        const pane = component_drive(health_pane, {state: {problems: [], remotes: [], health: {checked_at: NOW, counts: {}, areas}}});
        return pane.tiles.filter(v => (v.label !== 'Logs')).map(v => [v.label, v.note, v.wrong, v.leads]);
    }
    assert.deepStrictEqual(tiles([row('vps1', 'ok')], [row('git', 'ok')], []), [
        ['Remotes', 'all linked', '', null],
        ['Services', 'all answer', '', null],
        ['Forwards', 'none set up', '', null],
    ]);
    assert.deepStrictEqual(tiles([], [], []).map(v => v[1]), ['none yet', 'none yet', 'none set up'], 'not "0/0 all linked"');
    assert.deepStrictEqual(tiles([row('vps1', 'ok'), row('vps2', 'none')], [row('git', 'bad'), row('wiki', 'ok')], [row('5432', 'bad'), row('8123', 'bad')]), [
        ['Remotes', '', 'vps2 offline', {remote: 'vps2'}],
        ['Services', '', '1 not working', {table: 'services'}],
        ['Forwards', '', '2 not working', {table: 'forwards'}],
    ]);
    assert.deepStrictEqual(tiles([row('vps1', 'bad'), row('vps2', 'none')], [], [])[0], ['Remotes', '', '2 offline', {table: 'machines'}], 'as many as Home says');
});

// "What its checks say, one by one." in red under the name of a machine with a check that failed: a
// line that says nothing is wrong was read as what is wrong
test('the line under the name of a thing is red for what it says alone', async function () {
    const [health_pane] = await imported('health_pane');
    const pane = component_drive(health_pane, {state: health_state([], {})});
    const failed = {label: 'Disk', state: 'bad', text: '3% free', detail: null};
    assert.deepStrictEqual([
        pane.says_of('services', {...row('git', 'ok'), checks: []}),
        pane.says_of('services', {...row('git', 'bad'), checks: [failed]}),
        pane.says_of('services', {...row('git', 'bad'), checks: [{...failed, label: 'Status', detail: 'exited with 1'}]}),
    ], [
        {text: 'Every check of it is well.', tone: ''},
        {text: 'What its checks say, one by one.', tone: ''},
        {text: 'exited with 1', tone: 'bad'},
    ]);
});

// A fix that is out sent the reader to its machine's Overview, where nothing says a word of updates
test('a card\'s link opens the page that mends the problem, and is called by it', async function () {
    const [health_pane] = await imported('health_pane');
    const cards = [
        [{key: 'a', remote: 'vps1', tab: 'configure'}, 'Open Configure', ['tab', {remote: 'vps1', tab: 'configure', container: null}]],
        [{key: 'b', remote: 'vps1', tab: 'vulnerabilities'}, 'Open Vulnerabilities', ['tab', {remote: 'vps1', tab: 'vulnerabilities', container: null}]],
        [{key: 'c', remote: 'vps1', tab: 'logs'}, 'Open Logs', ['tab', {remote: 'vps1', tab: 'logs', container: null}]],
        [{key: 'd', remote: 'vps1', tab: 'docker'}, 'Open Docker', ['tab', {remote: 'vps1', tab: 'docker', container: null}]],
        [{key: 'e', remote: 'vps1', tab: 'docker', container: 'web'}, 'Open web', ['tab', {remote: 'vps1', tab: 'docker', container: 'web'}]],
        [{key: 'f', remote: 'vps1', service: 'git'}, 'Open git', ['select', 'git']],
        [{key: 'g', remote: 'vps1'}, 'Open vps1', ['remote', 'vps1']],
        [{key: 'h'}, null, null],
    ];
    for (const [said, text, emitted] of cards) {
        const item = Object.assign(problem(said.key), said);
        const state = health_state([item], {bad: 1});
        const html = await renderToString(createSSRApp(health_pane, {state, tally: {state: 'bad', text: '1 problem'}}));
        const links = Array.from(html.matchAll(/<button type="button" class="link">(Open [^<]*) →<\/button>/g)).map(v => v[1]);
        assert.deepStrictEqual(links, (text === null) ? [] : [text], said.key);
        if (emitted !== null) {
            const pane = component_drive(health_pane, {state});
            pane.click_open(item);
            assert.deepStrictEqual(pane.emitted, [emitted], said.key);
        }
    }
    const page = fs.readFileSync(path.join(PUBLIC, 'serviceman.js'), 'utf8');
    assert.match(page, /<health-pane [^>]*@tab="remote_tab_show"/);
});

async function imported(...names)
{
    const out = [];
    for (const name of names) {
        out.push((await import(path.join(PUBLIC, `${name}.js`))).default);
    }
    return out;
}

function problem(name)
{
    return {key: name, kind: 'service', level: 'bad', since: NOW, subject: name, cause: '', fix: '', remote: null, service: null, tab: null, container: null, link: null, mend: null};
}

function health_state(problems, counts)
{
    return {now: NOW, problems, remotes: [], services: [], health: {checked_at: NOW, counts: Object.assign({bad: 0, warn: 0, none: 0, ok: 20}, counts), areas: [{key: 'services', rows: [row('git', 'ok')]}]}};
}

function row(name, state)
{
    return {key: `x:${name}`, name, remote: name, service: null, state, checks: [{key: 'link', label: 'Link', state, text: '', detail: null}]};
}
