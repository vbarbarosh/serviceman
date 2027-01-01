const assert = require('assert');
const clipboard_stand_in = require('../clipboard_stand_in');
const component_drawn = require('../component_drawn');
const crypto = require('crypto');
const hardware_make = require('../hardware_make');
const hardware_stand_in = require('../hardware_stand_in');
const path = require('path');
const story_rig = require('./story_rig');
const {describe, it} = require('node:test');

const PUBLIC = path.join(__dirname, '..', '..', 'src', 'main', 'public');

// See notebooks_hardware_is_copied_to_ask_about_it_elsewhere.md.
describe('Notebook\'s hardware is copied to ask about it elsewhere | stories', function () {

    it('gives every block as text, the card that sleeps named and left asleep, and still has it once the notebook is closed', async function (t) {
        const token = crypto.randomBytes(16).toString('hex');
        const rig = await story_rig(t, {
            listen: {host: '127.0.0.1', port: 0},
            control: {host: 'serviceman.localhost', port: 0},
            remotes: [{name: 'laptop', token}],
            services: [],
        });
        const machine = rig.machine_start({token, env: hardware_stand_in(hardware_make(path.join(rig.dir, 'notebook'), 'notebook'))});
        await rig.until(async () => (await laptop_of(rig)).phase === 'online', 'the laptop dials in');

        const text = await card_copied(t, rig);
        assert.match(text, /^# laptop, \d{4}-\d\d-\d\d \d\d:\d\d\n\n## System\n/);
        assert.deepStrictEqual(Array.from(text.matchAll(/^## (.*)$/gm), v => v[1]), ['System', 'Processor', 'Memory', 'Video card 1', 'Video card 2', 'Motherboard', 'Network', 'Battery', 'USB', 'PCI']);
        assert.match(text, /\n## Video card 1\n- Name: NVIDIA GA107M \[GeForce RTX 3050 Ti Mobile\]\n- Power: asleep\n- Driver: nvidia · 570\.86\.10\n/);
        assert.match(text, /\n- BIOS: K9CN42WW · LENOVO · 03\/20\/2026\n/);
        assert.match(text, /\n## USB\n- 3-3: Realtek Semiconductor Corp\. Bluetooth Radio · 0bda:4852 · 12 Mbit\/s\n/);
        for (const secret of [hardware_make.SECRET, '0200c0a80001', token, String(rig.control_port)]) {
            assert.strictEqual(text.includes(secret), false, secret);
        }

        machine.process.kill('SIGTERM');
        await rig.until(async () => (await laptop_of(rig)).phase !== 'online', 'the laptop is closed');
        assert.match(await card_copied(t, rig), /\n- BIOS: K9CN42WW · LENOVO · 03\/20\/2026\n/);
    });

});

async function laptop_of(rig)
{
    return (await rig.call('GET', '/api/v1/status')).body.remotes.find(v => (v.name === 'laptop'));
}

// The Machine card of the laptop's page, as the browser draws it from what serviceman answers, and what its
// button copies once the hardware is there
async function card_copied(t, rig)
{
    const copied = [];
    clipboard_stand_in(t, async v => copied.push(v));
    const fetched = t.mock.method(globalThis, 'fetch', async function (url) {
        const answer = await rig.call('GET', url);
        return {ok: (answer.status === 200), status: answer.status, json: async () => answer.body};
    });
    const card = component_drawn((await import(path.join(PUBLIC, 'remote_machine.js'))).default, {view: await laptop_of(rig)});
    await rig.until(() => card.root.text().includes('Motherboard'), 'the hardware is on the page');
    card.event(card.root.find_class('ov-card-action')[0].find('button'), 'click');
    await rig.until(() => (copied.length > 0), 'it is copied');
    card.close();
    fetched.mock.restore();
    return copied[0];
}
