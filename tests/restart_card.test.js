const assert = require('assert');
const component_from_file = require('./component_from_file');
const path = require('path');
const test = require('node:test');
const {createSSRApp} = require('vue');
const {renderToString} = require('vue/server-renderer');

const PUBLIC = path.join(__dirname, '..', 'src', 'main', 'public');
const HOUR = 60*60*1000;

// Restart… stood on a machine only while an update there waited for one: any other was restarted
// by hand, in its Shell, with nobody to say first what ends
test('every machine that can be restarted has Restart… on its Configure tab, an update waiting or not', async function () {
    const idle = await configure_drawn({});
    assert.deepStrictEqual(button_of(idle.card), {text: 'Restart vps1…', primary: false, disabled: false});
    assert.match(idle.card, /Up 12d 4h, since /);
    assert.ok(idle.card.includes('An installed update wants') === false);

    const wanted = await configure_drawn({machine: {updates: {pending: 0, security: 0, held: 0, reboot: true}}});
    assert.deepStrictEqual(button_of(wanted.card), {text: 'Restart vps1…', primary: true, disabled: false});
    assert.ok(wanted.card.includes('An installed update wants the machine restarted.'));
});

test('its page asks first with nothing there that waits for it, and says so', async function () {
    const asked = await configure_drawn({}, ['restart']);
    assert.strictEqual(asked.title, 'Restart vps1');
    assert.match(asked.under, /you ask for it: no update there waits for one/);
    assert.ok(asked.under.includes('wants no restart now') === false);
    const wanted = await configure_drawn({machine: {updates: {pending: 0, security: 0, held: 0, reboot: true}}}, ['restart']);
    assert.match(wanted.under, /an installed update wants the machine restarted/);
});

test('a machine that cannot be restarted from the page says why, and what to do', async function () {
    const no_root = await configure_drawn({machine: {can: ['machine_restart']}});
    assert.strictEqual(button_of(no_root.card), null);
    assert.match(no_root.card, /Only a root half restarts a machine, and vps1 has none/);
    assert.match(no_root.card, /sudo ~\/serviceman-agent\/bin\/install-root/);

    for (const can of [['root', 'apt'], null]) {
        const old = await configure_drawn({machine: {can}});
        assert.strictEqual(button_of(old.card), null);
        assert.match(old.card, /The agent on this machine is from before restarting machines/);
    }

    const never = await configure_drawn({machine: null, phase: 'offline'});
    assert.strictEqual(button_of(never.card), null);
    assert.match(never.card, /Nothing is known about this machine yet/);

    const away = await configure_drawn({phase: 'offline'});
    assert.strictEqual(button_of(away.card).disabled, true);
    assert.ok(away.card.includes('Up 12d') === false, 'one away is up no more');
});

test('once asked, the card follows it: greyed while it goes, then how it ended', async function () {
    const now = Date.now();
    const asked = {phase: 'going', asked_at: now - 5000, by: 'systemctl reboot', down_at: null, back_at: null, ended_at: null, error: null};
    const going = await configure_drawn({restart: asked});
    assert.strictEqual(button_of(going.card).disabled, true);
    assert.match(going.card, /<span class="spin"><\/span>Going down · 5s: it said systemctl reboot/);
    const back = await configure_drawn({restart: Object.assign({}, asked, {phase: 'done', down_at: now - 90000, back_at: now - 30000, ended_at: now - 20000})});
    assert.strictEqual(button_of(back.card).disabled, false);
    assert.match(back.card, /<p class="ok">.*Restarted at .*, away 1m 0s/);
    const lost = await configure_drawn({restart: Object.assign({}, asked, {phase: 'error', error: 'vps1 is still up on the same boot'})});
    assert.match(lost.card, /<p class="bad">.*vps1 is still up on the same boot/);
});

// The Configure tab of vps1, up for twelve days, with what is told of it otherwise; the page
// under it open at these steps
//
//     out    {card, title, under}    its Restart card, what the head calls the page under, and it
async function configure_drawn({machine = {}, phase = 'online', restart = null}, at = [])
{
    const page_under = (await import(path.join(PUBLIC, 'page_under.js'))).default;
    const remote_configure = await component_from_file('serviceman.js', 'remote_configure');
    const told = Object.assign({can: ['root', 'machine_restart', 'apt'], uptime_ms: (12*24 + 4)*HOUR, updates: {pending: 0, security: 0, held: 0, reboot: false}}, machine);
    const view = {name: 'vps1', phase, restart, machine: (machine === null) ? null : told, agent_version: '1.40.0', agent_built: null, latency_ms: null, throughput_bps: null, update_refused: null};
    page_under.back_to(at);
    try {
        const drawn = {};
        const html = await renderToString(createSSRApp(remote_configure, {view, served: null, answering: true}), drawn);
        const from = html.indexOf('</span>Restart</h2>');
        assert.ok(from > 0, 'the tab has a Restart card');
        return {card: html.slice(from, html.indexOf('</section>', from)), title: page_under.title_of(at), under: ((drawn.teleports === undefined) ? '' : drawn.teleports['#page-under']) || ''};
    }
    finally {
        page_under.back_to([]);
    }
}

// Restart… in the card's head: {text, primary, disabled}, or null where there is none
function button_of(html)
{
    const found = /<button type="button" class="([^"]*cfg-act[^"]*)"( disabled)?>([^<]*)<\/button>/.exec(html);
    return (found === null) ? null : {text: found[3], primary: found[1].includes('primary'), disabled: (found[2] !== undefined)};
}
