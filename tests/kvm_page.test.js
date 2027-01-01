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
const CARD = {'/dev/dri/renderD128': 'closed', '/dev/kfd': 'closed'};

test('an app\'s form gives its container /dev/kvm and takes it away, and leaves the rest of its entry as it was', async function () {
    const plain = await form_of(PHONE, {});
    assert.deepStrictEqual(plain.entry_of(plain.model), PHONE);
    plain.model.devices.push('/dev/kvm');
    assert.deepStrictEqual(plain.entry_of(plain.model).devices, ['/dev/kvm']);

    const given = await form_of(GIVEN, {});
    assert.deepStrictEqual(given.entry_of(given.model), GIVEN);
    given.model.devices = [];
    assert.deepStrictEqual(given.entry_of(given.model), PHONE, 'taken away, its key goes');

    // On the machine itself there is no container to give it to
    const bare = await form_of(GIVEN, {});
    bare.model.image = '';
    const entry = bare.entry_of(bare.model);
    assert.deepStrictEqual([entry.image, entry.devices], [undefined, undefined]);
});

test('what a Save would change says the device', async function () {
    for (const [entry, devices, said] of [[PHONE, ['/dev/kvm'], ['device /dev/kvm added']], [GIVEN, [], ['device /dev/kvm removed']], [GIVEN, ['/dev/kvm'], []]]) {
        const form = await form_of(entry, {});
        form.draft.devices = devices;
        assert.deepStrictEqual([form.changed_ids, form.foot_changes], [(said.length === 0) ? [] : ['runs'], said]);
    }
});

// The two are ticks of one field, in whatever order they are pressed
test('an app\'s form gives it the video card beside /dev/kvm, and a Save says it in words', async function () {
    const plain = await form_of(PHONE, {});
    plain.model.devices.push('gpu');
    assert.deepStrictEqual(plain.entry_of(plain.model).devices, ['gpu']);

    const both = Object.assign({}, GIVEN, {devices: ['/dev/kvm', 'gpu']});
    const cases = [
        [PHONE, ['gpu'], ['video card added']],
        [both, ['/dev/kvm'], ['video card removed']],
        [both, ['gpu'], ['device /dev/kvm removed']],
        [GIVEN, ['gpu'], ['device /dev/kvm removed', 'video card added']],
        [both, ['gpu', '/dev/kvm'], []],
    ];
    for (const [entry, devices, said] of cases) {
        const form = await form_of(entry, {});
        form.draft.devices = devices;
        assert.deepStrictEqual([form.changed_ids, form.foot_changes], [(said.length === 0) ? [] : ['runs'], said], JSON.stringify(devices));
    }
});

// With none in its devices an app may as well never have had a card, and its next version would be given one
test('the video card taken off in an app\'s form leaves a word of it in the entry, and the tick put back takes it away', async function () {
    const both = Object.assign({}, GIVEN, {devices: ['/dev/kvm', 'gpu']});
    const card = Object.assign({}, PHONE, {devices: ['gpu']});
    const off = Object.assign({}, PHONE, {gpu: false});
    const cases = [
        [card, [], off],
        [both, ['/dev/kvm'], Object.assign({}, GIVEN, {gpu: false})],
        [both, ['gpu'], card],
        [both, [], off],
        [off, [], off],
        [off, ['/dev/kvm'], Object.assign({}, GIVEN, {gpu: false})],
        [off, ['gpu'], card],
        [PHONE, [], PHONE],
    ];
    for (const [entry, devices, saved] of cases) {
        const form = await form_of(entry, {});
        form.draft.devices = devices;
        assert.deepStrictEqual(form.entry_of(form.m), saved, JSON.stringify([entry, devices]));
        assert.deepStrictEqual(JSON.parse(form.config_text), saved, 'the page shows what Save writes');
    }

    // On the machine itself it is given none, and another kind reads no such word
    for (const [entry, change] of [[card, {image: ''}], [card, {type: 'docker', command: ''}], [off, {type: 'docker', command: ''}]]) {
        const form = await form_of(entry, {});
        Object.assign(form.draft, change);
        const {devices, gpu} = form.entry_of(form.m);
        assert.deepStrictEqual([devices, gpu], [undefined, undefined], JSON.stringify(change));
    }
});

// Neither form asks it of a program on the machine itself, and Settings shows it unasked only where it
// is given
test('a new app\'s form and the one that changes it have the tick beside the image', async function () {
    const {template} = await component_from_file('service_form.js', 'service_form');
    const [made] = template.match(/<template v-if="\(m\.image !== ''\)">\s*<label>User<\/label>[^]*?<\/template>/);
    assert.match(made, /<input type="checkbox" v-model="m\.devices" value="\/dev\/kvm">/);
    assert.match(made, /<input type="checkbox" v-model="m\.devices" value="gpu"> given the video card, where there is one/);
    const [changed] = template.match(/<template v-if="\(way_on\('image'\) && is_shown\('runs', 'devices'\)\)">[^]*?<\/template>/);
    assert.match(changed, /<input v-model="m\.devices" type="checkbox" value="\/dev\/kvm">/);
    assert.match(changed, /<input v-model="m\.devices" type="checkbox" value="gpu"> the video card, where there is one/);
    for (const form of [made, changed]) {
        // Each on a line of its own: side by side the second would stand as the first one's
        assert.strictEqual(form.match(/<label class="check wide"><input /g).length, 2);
        assert.match(form, /<p v-if="\(kvm_trouble !== ''\)" class="bad">\{\{ kvm_trouble \}\}<\/p>/);
        assert.match(form, /<p v-if="\(card_note !== ''\)" class="muted">\{\{ card_note \}\}<\/p>/);
    }

    const [given, plain, bare] = await Promise.all([GIVEN, PHONE, Object.assign({}, PHONE, {image: undefined})].map(v => form_of(v, {})));
    assert.deepStrictEqual([given, plain].map(v => v.is_shown('runs', 'devices')), [true, false]);
    plain.more.runs = true;
    assert.strictEqual(plain.is_shown('runs', 'devices'), true, 'More shows it');
    assert.deepStrictEqual([given, plain, bare].map(v => v.way_on('image')), [true, true, false]);
});

// Said where the app is, and before its next start says it
test('an app\'s Settings warn where its machine does not give it the device', async function () {
    const cases = [
        [{devices: {'/dev/kvm': 'open'}}, ''],
        [{devices: {'/dev/kvm': 'closed'}}, 'vps1 keeps /dev/kvm closed: its page opens it, or says how'],
        [{devices: {}}, 'vps1 has no /dev/kvm'],
        [{devices: null}, 'the agent on vps1 is from before it gave one: it updates itself within a minute'],
        [null, ''],
    ];
    for (const [machine, said] of cases) {
        const given = await form_of(GIVEN, machine);
        assert.strictEqual(given.kvm_trouble, said);
        const plain = await form_of(PHONE, machine);
        assert.strictEqual(plain.kvm_trouble, '', 'one that asks for none is told nothing');
    }
    const tagged = await form_of(Object.assign({}, GIVEN, {remote: '#gpu'}), {devices: {}});
    assert.strictEqual(tagged.kvm_trouble, '', 'any machine of a tag: nobody knows which yet');
});

// It runs all the same: what is said is no fault, and each device has words of its own
test('an app\'s Settings say where its machine has no video card for it, and warn of none', async function () {
    const cases = [
        [{devices: {gpu: 'open'}}, ''],
        [{devices: {gpu: 'closed'}}, 'vps1 keeps its video card closed: its page opens it, or says how'],
        [{devices: {gpu: 'none'}}, 'vps1 has no video card for an app: it computes on the processor there'],
        [{devices: {'/dev/kvm': 'open'}}, 'the agent on vps1 is from before it gave one: it updates itself within a minute'],
        [{devices: null}, 'the agent on vps1 is from before it gave one: it updates itself within a minute'],
        [null, ''],
    ];
    for (const [machine, said] of cases) {
        const given = await form_of(Object.assign({}, PHONE, {devices: ['gpu']}), machine);
        assert.deepStrictEqual([given.card_note, given.kvm_trouble], [said, ''], JSON.stringify(machine));
        const phone = await form_of(GIVEN, machine);
        assert.strictEqual(phone.card_note, '', 'one that asks for none is told nothing');
    }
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

// A card is said by its nodes: ROCm's may be closed beside one that is open, and open beside a closed
// one it is given to nobody
test('a machine\'s card says its video card by its nodes, and ROCm\'s closed beside an open one', async function () {
    const cases = [
        [{gpu: 'open'}, {'/dev/dri/renderD128': 'open'}, 'Video card /dev/dri/renderD128 open to apps'],
        [{gpu: 'open'}, {'/dev/dri/renderD128': 'open', '/dev/dri/renderD129': 'open', '/dev/kfd': 'open'}, 'Video card /dev/dri/renderD128 , /dev/dri/renderD129 , /dev/kfd open to apps'],
        [{gpu: 'open'}, {'/dev/dri/renderD128': 'open', '/dev/kfd': 'closed'}, 'Video card /dev/dri/renderD128 open to apps · /dev/kfd for ROCm, closed to apps · Open it · By hand'],
        [{gpu: 'open'}, {'/dev/dri/renderD128': 'open', '/dev/dri/renderD129': 'closed', '/dev/kfd': 'closed'}, 'Video card /dev/dri/renderD128 open to apps · /dev/dri/renderD129 , /dev/kfd closed to apps · Open it · By hand'],
        [{gpu: 'closed'}, CARD, 'Video card /dev/dri/renderD128 , /dev/kfd closed to apps · Open it · By hand'],
        [{gpu: 'closed'}, {'/dev/dri/renderD128': 'closed', '/dev/kfd': 'open'}, 'Video card /dev/dri/renderD128 closed to apps · Open it · By hand'],
        [{gpu: 'none'}, {}, 'Video card none here to give an app'],
        // An agent from before it, and one from before any device
        [{'/dev/kvm': 'open'}, null, ''],
        [null, null, ''],
    ];
    for (const [devices, gpu_nodes, said] of cases) {
        assert.strictEqual(await fact_of({devices, gpu_nodes, can: CAN}, 'online', 'gpu'), said, JSON.stringify([devices, gpu_nodes]));
    }
    assert.strictEqual(await fact_of({devices: {gpu: 'open'}, gpu_nodes: {'/dev/dri/renderD128': 'open'}, docker: null, can: CAN}, 'online', 'gpu'), '');
    assert.strictEqual(await fact_of({devices: {gpu: 'closed'}, gpu_nodes: CARD, can: ['device_open']}, 'online', 'gpu'), 'Video card /dev/dri/renderD128 , /dev/kfd closed to apps · By hand');
});

// It has a line of its own, by a state in place of open and closed, and a By hand of its own: no press of
// udev's opens it
test('a machine\'s card says its NVIDIA card on a line of its own, and offers the lines where some help', async function () {
    const open = {'nvidia.com/gpu=all': 'open'};
    const closed = {'nvidia.com/gpu=all': 'closed'};
    const cases = [
        [open, '', 'nvidia.com/gpu=all Available'],
        [{'/dev/dri/renderD128': 'open', ...open}, '', '/dev/dri/renderD128 open to apps nvidia.com/gpu=all Available'],
        [closed, 'toolkit', 'nvidia.com/gpu=all NVIDIA Container Toolkit missing · By hand'],
        [closed, 'file', 'nvidia.com/gpu=all CDI file outdated · By hand'],
        [closed, 'cdi', 'nvidia.com/gpu=all CDI disabled · By hand'],
        [closed, 'engine', 'nvidia.com/gpu=all Docker 25 required'],
        [{'/dev/dri/renderD128': 'open', ...closed}, 'toolkit', '/dev/dri/renderD128 open to apps nvidia.com/gpu=all NVIDIA Container Toolkit missing · By hand'],
        [{'/dev/dri/renderD128': 'closed', ...closed}, 'engine', '/dev/dri/renderD128 closed to apps · Open it · By hand nvidia.com/gpu=all Docker 25 required'],
        // ROCm's node is given beside a card's alone, and NVIDIA's is none of those
        [{'/dev/dri/renderD128': 'closed', '/dev/kfd': 'open', ...open}, '', '/dev/dri/renderD128 closed to apps · Open it · By hand nvidia.com/gpu=all Available'],
        // A reason of an agent newer than this page, and one that is none
        [closed, 'another', 'nvidia.com/gpu=all Unavailable'],
        [closed, null, 'nvidia.com/gpu=all Unavailable'],
    ];
    for (const [gpu_nodes, nvidia_lacks, said] of cases) {
        const gpu = Object.values(gpu_nodes).includes('open') ? 'open' : 'closed';
        assert.strictEqual(await fact_of({devices: {gpu}, gpu_nodes, nvidia_lacks, can: CAN}, 'online', 'gpu'), `Video card ${said}`, JSON.stringify([gpu_nodes, nvidia_lacks]));
    }
    assert.strictEqual(await fact_of({devices: {gpu: 'closed'}, gpu_nodes: closed, nvidia_lacks: 'engine', docker: 'podman 4.0.3', can: CAN}, 'online', 'gpu'), 'Video card nvidia.com/gpu=all Podman 4.1 required');
});

// Nothing a machine says is in them
test('the lines by hand for an NVIDIA card are NVIDIA\'s own, and are no part of those for the card beside it', async function () {
    async function hand_of(nvidia_lacks, docker = 'docker 28.0.0') {
        const gpu_nodes = {'/dev/dri/renderD128': 'closed', 'nvidia.com/gpu=all': 'closed'};
        const {fact} = await device_of({devices: {gpu: 'closed'}, gpu_nodes, nvidia_lacks, docker, can: []}, 'gpu');
        assert.deepStrictEqual(fact.closed, ['/dev/dri/renderD128']);
        assert.strictEqual(fact.nvidia.warning, fact.nvidia.lines.includes('sudo systemctl restart docker') ? 'Stops running containers' : '');
        return fact.nvidia.lines;
    }
    const docker = await hand_of('toolkit');
    assert.deepStrictEqual([docker.length, docker.slice(-3)], [5, ['sudo apt-get update', 'sudo apt-get install -y nvidia-container-toolkit', 'sudo systemctl restart nvidia-cdi-refresh']]);
    assert.deepStrictEqual(await hand_of('file'), docker);

    // Some of podman's read one folder, and the toolkit writes in the other
    const podman = await hand_of('toolkit', 'podman 5.4.2');
    assert.deepStrictEqual([podman.slice(0, 5), podman.slice(5)], [docker, ['sudo mkdir -p /etc/cdi', 'sudo ln -sf /var/run/cdi/nvidia.yaml /etc/cdi/nvidia.yaml']]);
    assert.deepStrictEqual(await hand_of('cdi'), ['sudo nvidia-ctk runtime configure --runtime=docker --cdi.enabled', 'sudo systemctl restart docker']);
    assert.deepStrictEqual([await hand_of('engine'), await hand_of('x; reboot')], [[], []]);
});

// The lines are run with sudo by whoever copies them: they are the rule the press writes, and a
// machine cannot put more than its user's name into them
test('the lines by hand write the rule the press does, and hold no name that is more than one', async function () {
    for (const device of ['/dev/kvm', 'gpu']) {
        const {file, trigger} = agent_device_open.RULE_BY_DEVICE[device];
        function text_of(user) {
            const rules = agent_device_open.rule_text(user, device).split('\n').filter(v => ((v !== '') && (v.startsWith('#') === false)));
            const asked = trigger.map(v => v.replace('renderD*', '\'renderD*\''));
            return [`echo '${rules.join('\n')}' | sudo tee ${file}`, 'sudo udevadm control --reload', `sudo udevadm trigger ${asked.join(' ')}`].join('\n');
        }
        const machine = {devices: {'/dev/kvm': 'closed', gpu: 'closed'}, gpu_nodes: CARD, can: []};
        assert.strictEqual((await device_of(machine, device)).hand_text, text_of('user'));
        for (const user of ['x\'; reboot; \'', 'me", RUN+="/bin/sh', '$(reboot)', '', null]) {
            assert.strictEqual((await device_of(Object.assign({user}, machine), device)).hand_text, text_of('the-user-of-its-agent'), String(user));
        }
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
    const fact = await device_of({devices: {'/dev/kvm': 'closed'}, can: CAN}, '/dev/kvm');
    await fact.open();
    assert.deepStrictEqual(asked, [['POST', '/api/v1/remotes/vps1/devices/open', '{"device":"/dev/kvm"}']]);
    assert.deepStrictEqual([fact.busy, fact.error], [true, '']);
    fact.view.machine.devices = {'/dev/kvm': 'open'};
    (await component_of('remote_device')).watch.parts_text.call(fact);
    assert.deepStrictEqual([fact.stands, fact.busy], ['open', false]);

    // ROCm's node opens beside a card that stood open before: what the press waits for is its text
    const card = await device_of({devices: {gpu: 'open'}, gpu_nodes: {'/dev/dri/renderD128': 'open', '/dev/kfd': 'closed'}, can: CAN}, 'gpu');
    const before_press = card.parts_text;
    await card.open();
    assert.deepStrictEqual(asked.pop(), ['POST', '/api/v1/remotes/vps1/devices/open', '{"device":"gpu"}']);
    card.view.machine.gpu_nodes = {'/dev/dri/renderD128': 'open', '/dev/kfd': 'open'};
    assert.notStrictEqual(card.parts_text, before_press);

    answer = {ok: false, status: 502, json: async () => ({error: 'remote vps1: no udevadm is on this machine'})};
    const refused = await device_of({devices: {'/dev/kvm': 'closed'}, can: CAN}, '/dev/kvm');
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

async function device_of(machine, device)
{
    return component_drive(await component_of('remote_device'), {device, view: view_of(machine)});
}

// The fact as its page draws it, in words
async function fact_of(machine, phase, device = '/dev/kvm')
{
    const html = await renderToString(createSSRApp(await component_of('remote_device'), {device, view: view_of(machine, phase)}));
    return html.replace(/<!--.*?-->/g, '').replace(/<[^>]*>/g, ' ').replace(/&#39;/g, '\'').replace(/\s+/g, ' ').trim();
}
