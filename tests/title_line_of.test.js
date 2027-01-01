const assert = require('assert');
const component_drive = require('./component_drive');
const fs = require('fs');
const path = require('path');
const test = require('node:test');

const PUBLIC = path.join(__dirname, '..', 'src', 'main', 'public');

test('a title is a line under its name, but where it only says the name again', async function () {
    const title_line_of = await page_file('title_line_of');
    const said = [['vps1', 'VPS in Helsinki'], ['pizza', '🍕'], ['vps1', 'vps1.example.com'], ['eu-vps-1', 'eu.vps.1'], ['laptop', 'Laptop'], ['my-shop', 'My shop'], ['notes', 'notes'], ['notes', ''], ['notes', null], ['notes', undefined]];
    assert.deepStrictEqual(said.map(v => title_line_of({name: v[0], title: v[1]})), ['VPS in Helsinki', '🍕', 'vps1.example.com', '', '', '', '', '', '', '']);
});

// The head of eu-vps-1 said eu.vps.1 under its name, then its system and its agent, which its card
// and its pill say; the head of the card under it said eu.vps.1 once more
test('a remote and a service say their name once: on their page, in the list and on a tile', async function () {
    const page = fs.readFileSync(path.join(PUBLIC, 'serviceman.js'), 'utf8');
    const from = page.indexOf('<div class="item-what">', page.indexOf('const remote_page = {'));
    const head = page.slice(from, page.indexOf('<item-facts', from));
    assert.deepStrictEqual(head.match(/class="item-line".*/g), ['class="item-line"><span>{{ line_title }}</span></div>']);
    const remote_machine = await page_file('remote_machine');
    assert.doesNotMatch(remote_machine.template, /hostname/);

    const machine_card = await page_file('machine_card');
    const remote = {name: 'eu-vps-1', title: 'eu.vps.1', phase: 'offline', left_at: null, machine: null};
    assert.deepStrictEqual(machine_card(remote, 'server', 2, false).lines, ['2 services', 'Not connected']);

    const pane = component_drive(await page_file('services_pane'), {state: {services: [], remotes: []}, remote: null});
    const service = {name: 'my-shop', title: 'My shop', type: 'shell', phase: 'stopped', doing: null, progress_text: null, error: null, remotes: [], instances: [], publish: {hosts: []}, policy: {start: 'on_demand', instances: {max: 1}}};
    assert.strictEqual(pane.row_of(service).line, '');
    assert.strictEqual(pane.row_of(Object.assign({}, service, {title: 'The shop on the corner'})).line, 'The shop on the corner');
});

async function page_file(name)
{
    return (await import(path.join(PUBLIC, `${name}.js`))).default;
}
