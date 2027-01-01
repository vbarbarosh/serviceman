const agent_device_open = require('../src/agent/src/agent_device_open');
const assert = require('assert');
const card_make = require('./card_make');
const fs = require('fs');
const nvidia_make = require('./nvidia_make');
const os = require('os');
const path = require('path');
const test = require('node:test');

const RULE = '/etc/udev/rules.d/90-serviceman-kvm.rules';
const CARD_RULE = '/etc/udev/rules.d/90-serviceman-card.rules';
const CARD_TRIGGER = 'trigger --subsystem-match=drm --subsystem-match=kfd --sysname-match=renderD* --sysname-match=kfd';
const USER = os.userInfo().username;

// The rule and the way back are read by whoever finds the file on the machine
test('the press writes a rule a person can read and undo, has udev read it, and looks at the device', async function (t) {
    const machine = machine_make(t, {});
    assert.deepStrictEqual(await agent_device_open(machine.options, USER, {device: '/dev/kvm'}), {device: '/dev/kvm', user: USER, file: RULE});
    assert.strictEqual(fs.readFileSync(path.join(machine.base, RULE), 'utf8'), [
        `# Written by serviceman: ${USER}, who runs its agent here, may open /dev/kvm,`,
        '# and so may an app that is given it. To undo it, delete this file and run',
        '#     udevadm control --reload',
        '#     chown root /dev/kvm',
        `KERNEL=="kvm", SUBSYSTEM=="misc", OWNER="${USER}", OPTIONS+="static_node=kvm"`,
        '',
    ].join('\n'));
    assert.strictEqual(fs.statSync(path.join(machine.base, RULE)).mode & 0o777, 0o644);
    assert.deepStrictEqual(machine.asked(), ['control --reload', 'trigger --name-match=kvm', 'settle']);

    // Pressed again it is the same rule
    await agent_device_open(machine.options, USER, {device: '/dev/kvm'});
    assert.strictEqual(fs.readdirSync(path.dirname(path.join(machine.base, RULE))).length, 1);
});

// The card and ROCm's own node in one file, each by a rule of its own
test('the press opens the video card by a rule for each of its nodes, beside the one of /dev/kvm', async function (t) {
    const machine = machine_make(t, {cards: {renderD128: {driver: 'amdgpu', mode: 0o660}}, kfd: 0o660});
    await agent_device_open(machine.options, USER, {device: '/dev/kvm'});
    assert.deepStrictEqual(await agent_device_open(machine.options, USER, {device: 'gpu'}), {device: 'gpu', user: USER, file: CARD_RULE});
    assert.strictEqual(fs.readFileSync(path.join(machine.base, CARD_RULE), 'utf8'), [
        `# Written by serviceman: ${USER}, who runs its agent here, may open the video card,`,
        '# and so may an app that is given it. To undo it, delete this file and run',
        '#     udevadm control --reload',
        '#     chown root /dev/dri/renderD* /dev/kfd',
        `KERNEL=="renderD*", SUBSYSTEM=="drm", OWNER="${USER}"`,
        `KERNEL=="kfd", SUBSYSTEM=="kfd", OWNER="${USER}"`,
        '',
    ].join('\n'));
    assert.deepStrictEqual(machine.asked().slice(-3), ['control --reload', CARD_TRIGGER, 'settle']);
    assert.deepStrictEqual(fs.readdirSync(path.dirname(path.join(machine.base, RULE))), [path.basename(CARD_RULE), path.basename(RULE)]);
});

// One its apps could not compute on is no card to open, and nothing is written for it
test('a machine without a card for an app is said so, and one whose card stays closed has its rule taken out', async function (t) {
    for (const cards of [{}, {renderD128: {driver: 'nvidia', mode: 0o660}}, {renderD128: {driver: 'virtio_gpu', mode: 0o660}}]) {
        const bare = machine_make(t, {cards, kfd: 0o660});
        await assert.rejects(agent_device_open(bare.options, USER, {device: 'gpu'}), {message: 'this machine has no video card for an app'});
        assert.deepStrictEqual([fs.existsSync(path.join(bare.base, '/etc')), bare.asked()], [false, []]);
    }

    // Every node of it has to be the user's by then. Here each is the user's of the tests, where root was
    // to have it
    const deaf = machine_make(t, {cards: {renderD128: {driver: 'i915', mode: 0o660}}});
    await assert.rejects(agent_device_open(deaf.options, 'root', {device: 'gpu'}), {message: 'udev read the rule, and /dev/dri/renderD128 is still not root\'s; the rule is taken out again'});
    assert.deepStrictEqual(fs.readdirSync(path.join(deaf.base, path.dirname(CARD_RULE))), []);
});

// No rule of udev's gives an NVIDIA card to a container: it is none to open, and is left as it is where a
// press opens the one beside it
test('the press opens the card beside an NVIDIA one, and none where that is alone', async function (t) {
    for (const nvidia of [{}, {files: {}}]) {
        const alone = machine_make(t, {nvidia});
        await assert.rejects(agent_device_open(alone.options, USER, {device: 'gpu'}), {message: 'this machine has no video card for an app'});
        assert.deepStrictEqual([fs.existsSync(path.join(alone.base, '/etc/udev')), alone.asked()], [false, []]);
    }
    const both = machine_make(t, {cards: {renderD128: {driver: 'i915', mode: 0o600}}, nvidia: {files: {}}});
    assert.deepStrictEqual(await agent_device_open(both.options, USER, {device: 'gpu'}), {device: 'gpu', user: USER, file: CARD_RULE});
});

// The name goes between quotes into a file udev reads as root: another rule in it would run a
// program as root, and udev has `$` and `%` for its own
test('a user whose name could be read as more than a name gets no rule', async function (t) {
    const machine = machine_make(t, {});
    const names = ['', 'me"', 'me", RUN+="/bin/sh -c id', 'me"\nKERNEL=="sda", OWNER="me', 'me\n', '$env{ID}', '%k', 'me you', 'me\\', '-u', '1000', '../me', 'me;id', 'me,you', 'домен'];
    for (const name of names) {
        for (const device of ['/dev/kvm', 'gpu']) {
            assert.throws(() => agent_device_open.rule_text(name, device), /is no name a rule of udev's can hold/, JSON.stringify(name));
            await assert.rejects(agent_device_open(machine.options, name, {device}), /is no name a rule of udev's can hold/);
        }
    }
    for (const name of ['user', '_apt', 'Greta', 'svc-app', 'app.one', 'user_1']) {
        assert.strictEqual(agent_device_open.rule_text(name, '/dev/kvm').split(`OWNER="${name}"`).length, 2);
        assert.strictEqual(agent_device_open.rule_text(name, 'gpu').split(`OWNER="${name}"`).length, 3);
    }
    await assert.rejects(agent_device_open(machine.options, 'nobody-of-that-name', {device: '/dev/kvm'}), {message: 'no user named nobody-of-that-name is on this machine'});
    assert.deepStrictEqual([fs.existsSync(path.join(machine.base, '/etc')), machine.asked()], [false, []], 'nothing was written or run');
});

test('no other device is opened, whatever it is named as', async function (t) {
    const machine = machine_make(t, {});
    for (const device of ['/dev/sda', '/dev/../dev/kvm', '/dev/kvm/', 'kvm', '/dev/kvm,/dev/mem', ['/dev/kvm'], '/dev/dri/card0', '/dev/dri/renderD128', '/dev/kfd', 'GPU', ['gpu'], '', null, undefined, {}]) {
        await assert.rejects(agent_device_open(machine.options, USER, {device}), /^Error: an app is given \/dev\/kvm or gpu alone, not /, JSON.stringify(device));
    }
    assert.deepStrictEqual([fs.existsSync(path.join(machine.base, '/etc')), machine.asked()], [false, []]);
});

test('a machine without the device, or without udev, is said so, and nothing is written', async function (t) {
    const bare = machine_make(t, {});
    fs.rmSync(path.join(bare.base, '/dev/kvm'));
    await assert.rejects(agent_device_open(bare.options, USER, {device: '/dev/kvm'}), {message: 'this machine has no /dev/kvm'});
    const no_udev = machine_make(t, {});
    fs.rmSync(path.join(no_udev.base, '/usr/bin/udevadm'));
    await assert.rejects(agent_device_open(no_udev.options, USER, {device: '/dev/kvm'}), {message: 'no udevadm is on this machine, so no rule of udev\'s opens /dev/kvm here'});
    assert.deepStrictEqual([bare, no_udev].map(v => fs.existsSync(path.join(v.base, '/etc'))), [false, false]);
});

// What did not open the device is not left on the machine: the rule goes, or the one before it
// comes back, and udev is told
test('a rule that changed nothing, or that udev refused, is taken out again', async function (t) {
    const failed = machine_make(t, {trigger: 'echo "Failed to open the device kvm: No such device" >&2; exit 1'});
    await assert.rejects(agent_device_open(failed.options, USER, {device: '/dev/kvm'}), {message: 'udevadm trigger --name-match=kvm: Failed to open the device kvm: No such device; the rule is taken out again'});
    assert.deepStrictEqual([fs.readdirSync(path.join(failed.base, path.dirname(RULE))), failed.asked()], [[], ['control --reload', 'trigger --name-match=kvm', 'control --reload']]);

    // The device stays its owner's: here the user of the tests', where root was to have it
    const deaf = machine_make(t, {});
    fs.mkdirSync(path.join(deaf.base, path.dirname(RULE)), {recursive: true});
    fs.writeFileSync(path.join(deaf.base, RULE), '# by hand\n');
    await assert.rejects(agent_device_open(deaf.options, 'root', {device: '/dev/kvm'}), {message: 'udev read the rule, and /dev/kvm is still not root\'s; the rule is taken out again'});
    assert.strictEqual(fs.readFileSync(path.join(deaf.base, RULE), 'utf8'), '# by hand\n');
    assert.deepStrictEqual(deaf.asked().slice(-2), ['settle', 'control --reload']);
});

// A machine under a folder: a /dev/kvm that is this user's, the video cards given (card_make), with
// `nvidia` one of NVIDIA's too (nvidia_make), and a udevadm that keeps what it was asked, `trigger` what
// it does then
function machine_make(t, {trigger = 'exit 0', cards = {}, kfd = null, nvidia = null})
{
    const base = fs.mkdtempSync(path.join(os.tmpdir(), 'agent-device-open-'));
    t.after(() => fs.rmSync(base, {recursive: true, force: true}));
    if (nvidia === null) {
        card_make(base, cards, kfd);
    }
    else {
        nvidia_make(base, cards, nvidia);
    }
    fs.mkdirSync(path.join(base, '/usr/bin'), {recursive: true});
    fs.writeFileSync(path.join(base, '/dev/kvm'), '');
    fs.writeFileSync(path.join(base, '/usr/bin/udevadm'), `#!/bin/sh\necho "$*" >> ${base}/asked\nif [ "$1" = trigger ]; then ${trigger}; fi\n`, {mode: 0o755});
    return {
        base,
        options: {security_root_dir: base},
        asked: function () {
            const file = path.join(base, 'asked');
            return fs.existsSync(file) ? fs.readFileSync(file, 'utf8').trim().split('\n') : [];
        },
    };
}
