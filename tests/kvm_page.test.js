const agent_device_open = require('../src/agent/src/agent_device_open');
const assert = require('assert');
const component_drive = require('./component_drive');
const component_from_file = require('./component_from_file');
const path = require('path');
const test = require('node:test');
const {createSSRApp} = require('vue');
const {renderToString} = require('vue/server-renderer');

const PUBLIC = path.join(__dirname, '..', 'src', 'main', 'public');
const PHONE = {name: 'phone', type: 'shell', remote: 'vps1', image: 'node:26-alpine', command: 'bin/run', cwd: '/srv/phone', publish: {host: 'phone.localhost', port: 8080}};
const GIVEN = {name: 'phone', type: 'shell', remote: 'vps1', image: 'node:26-alpine', devices: ['/dev/kvm'], command: 'bin/run', cwd: '/srv/phone', publish: {host: 'phone.localhost', port: 8080}};
const CAN = ['device_open', 'root'];

test('an app\'s form gives its container /dev/kvm and takes it away, and leaves the rest of its entry as it was', async function () {
    const plain = await form_of(PHONE, {});
    assert.deepStrictEqual(plain.entry_of(plain.model), PHONE);
    plain.model.devices.push('/dev/kvm');
    assert.deepStrictEqual(plain.entry_of(plain.model).devices, ['/dev/kvm']);

    const given = await form_of(GIVEN, {});
    assert.deepStrictEqual(given.entry_of(given.model), GIVEN);
    assert.ok(given.summary_of('runs', given.model).lines.includes('given /dev/kvm'));
    given.model.devices = [];
    assert.deepStrictEqual(given.entry_of(given.model), PHONE, 'taken away, its key goes');

    // On the machine itself there is no container to give it to
    const bare = await form_of(GIVEN, {});
    bare.model.image = '';
    const entry = bare.entry_of(bare.model);
    assert.deepStrictEqual([entry.image, entry.devices], [undefined, undefined]);
});

test('what a Save would change says the device', async function () {
    for (const [entry, devices, said] of [[PHONE, ['/dev/kvm'], ['given /dev/kvm']], [GIVEN, [], ['/dev/kvm taken away']], [GIVEN, ['/dev/kvm'], []]]) {
        const form = await form_of(entry, {});
        form.draft = JSON.parse(JSON.stringify(form.model));
        form.draft.devices = devices;
        form.editing = 'runs';
        form.cmd = {text: 'bin/run'};
        assert.deepStrictEqual([form.changed_ids, form.runs_changes], [(said.length === 0) ? [] : ['runs'], said]);
    }
});

// It is folded away with the image it is for, so the folded row names it, and neither form asks it of a
// program on the machine itself
test('a new app\'s form and the one that changes it have the tick beside the image', async function () {
    const component = await component_from_file('service_form.js', 'service_form');
    const forms = component.template.split('v-if="((section.id === \'runs\') && (m.type === \'shell\')').slice(1);
    assert.strictEqual(forms.length, 2);
    for (const form of forms) {
        const [asked] = form.match(/<template v-if="\(m\.image !== ''\)">\s*<label>User<\/label>[^]*?<\/template>/);
        assert.match(asked, /<input type="checkbox" v-model="m\.devices" value="\/dev\/kvm">/);
        assert.match(asked, /<p v-if="\(kvm_trouble !== ''\)" class="bad">\{\{ kvm_trouble \}\}<\/p>/);
    }
    const given = await form_of(GIVEN, {});
    given.draft = JSON.parse(JSON.stringify(given.model));
    given.editing = 'runs';
    given.cmd = {text: 'bin/run'};
    assert.strictEqual(given.fold_says, 'port 8080, in node:26-alpine, given /dev/kvm, no install or update lines, no variables');
});

// Said where the app is, and before its next start says it
test('an app\'s row warns where its machine does not give it the device', async function () {
    const cases = [
        [{devices: {'/dev/kvm': 'open'}}, ''],
        [{devices: {'/dev/kvm': 'closed'}}, 'vps1 keeps /dev/kvm closed: its page opens it, or says how'],
        [{devices: {}}, 'vps1 has no /dev/kvm'],
        [{devices: null}, 'the agent on vps1 is from before it gave one: it updates itself within a minute'],
        [null, ''],
    ];
    for (const [machine, said] of cases) {
        const given = await form_of(GIVEN, machine);
        assert.strictEqual(given.summary_of('runs', given.model).warn, said);
        const plain = await form_of(PHONE, machine);
        assert.strictEqual(plain.summary_of('runs', plain.model).warn, '', 'one that asks for none is told nothing');
    }
    const tagged = await form_of(Object.assign({}, GIVEN, {remote: '#gpu'}), {devices: {}});
    assert.strictEqual(tagged.summary_of('runs', tagged.model).warn, '', 'any machine of a tag: nobody knows which yet');
});

test('a machine\'s card says its /dev/kvm is open, closed or not there, and nothing where nobody can say or nothing runs in a container', async function () {
    assert.strictEqual(await fact_of({devices: {'/dev/kvm': 'open'}, can: CAN}), 'Virtualization /dev/kvm open to apps');
    assert.strictEqual(await fact_of({devices: {'/dev/kvm': 'closed'}, can: CAN}), 'Virtualization /dev/kvm closed to apps · Open it · By hand');
    assert.strictEqual(await fact_of({devices: {}, can: CAN}), 'Virtualization no /dev/kvm here to give an app');
    assert.strictEqual(await fact_of({devices: null, can: CAN}), '');
    assert.strictEqual(await fact_of({devices: {'/dev/kvm': 'open'}, docker: null, can: CAN}), '');

    // No root half, one whose agent is from before the press, and a machine that is away
    for (const [can, phase] of [[['device_open'], 'online'], [['root'], 'online'], [null, 'online'], [CAN, 'offline']]) {
        assert.strictEqual(await fact_of({devices: {'/dev/kvm': 'closed'}, can}, phase), 'Virtualization /dev/kvm closed to apps · By hand');
    }
});

// The lines are run with sudo by whoever copies them: they are the rule the press writes, and a
// machine cannot put more than its user's name into them
test('the lines by hand write the rule the press does, and hold no name that is more than one', async function () {
    const lines = (await kvm_of({devices: {'/dev/kvm': 'closed'}, can: []})).hand_text.split('\n');
    const rule = agent_device_open.rule_text('user').split('\n').find(v => (v.startsWith('#') === false));
    assert.deepStrictEqual(lines, [`echo '${rule}' | sudo tee ${agent_device_open.RULE_FILE}`, 'sudo udevadm control --reload', 'sudo udevadm trigger --name-match=kvm']);
    for (const user of ['x\'; reboot; \'', 'me", RUN+="/bin/sh', '$(reboot)', '', null]) {
        const {hand_text} = await kvm_of({user, devices: {'/dev/kvm': 'closed'}, can: []});
        assert.strictEqual(hand_text.split('\n')[0], `echo 'KERNEL=="kvm", SUBSYSTEM=="misc", OWNER="the-user-of-its-agent", OPTIONS+="static_node=kvm"' | sudo tee ${agent_device_open.RULE_FILE}`, String(user));
    }
});

test('the press asks serviceman for the device, waits for the status to say it is open, and says why it could not', async function (t) {
    const before = globalThis.fetch;
    t.after(function () {
        globalThis.fetch = before;
    });
    const asked = [];
    let answer = {ok: true, status: 200, json: async () => ({remote: 'vps1', devices: {'/dev/kvm': 'open'}})};
    globalThis.fetch = async function (url, options) {
        asked.push([options.method, url, options.body]);
        return answer;
    };
    const fact = await kvm_of({devices: {'/dev/kvm': 'closed'}, can: CAN});
    await fact.open();
    assert.deepStrictEqual(asked, [['POST', '/api/v1/remotes/vps1/devices/open', '{"device":"/dev/kvm"}']]);
    assert.deepStrictEqual([fact.busy, fact.error], [true, '']);
    fact.view.machine.devices = {'/dev/kvm': 'open'};
    (await component_of('remote_kvm')).watch.stands.call(fact);
    assert.deepStrictEqual([fact.stands, fact.busy], ['open', false]);

    answer = {ok: false, status: 502, json: async () => ({error: 'remote vps1: no udevadm is on this machine'})};
    const refused = await kvm_of({devices: {'/dev/kvm': 'closed'}, can: CAN});
    await refused.open();
    assert.deepStrictEqual([refused.busy, refused.error], [false, 'remote vps1: no udevadm is on this machine']);
});

// The form of an app on vps1, whose machine is as given
async function form_of(entry, machine)
{
    return component_drive(await component_from_file('service_form.js', 'service_form'), {original: entry, defaults: {}, names: [], remotes: [{name: 'vps1', title: null, phase: 'online', machine}], tied: [], stands: 'served', start: ''});
}

async function component_of(name)
{
    return (await import(path.join(PUBLIC, `${name}.js`))).default;
}

function view_of(machine, phase = 'online')
{
    return {name: 'vps1', title: null, phase, machine: Object.assign({docker: 'docker 28.0.0', user: 'user'}, machine)};
}

async function kvm_of(machine)
{
    return component_drive(await component_of('remote_kvm'), {view: view_of(machine)});
}

// The fact as its page draws it, in words
async function fact_of(machine, phase)
{
    const html = await renderToString(createSSRApp(await component_of('remote_kvm'), {view: view_of(machine, phase)}));
    return html.replace(/<!--.*?-->/g, '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
}
