const agent_device_open = require('../src/agent/src/agent_device_open');
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const test = require('node:test');

const RULE = '/etc/udev/rules.d/90-serviceman-kvm.rules';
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

// The name goes between quotes into a file udev reads as root: another rule in it would run a
// program as root, and udev has `$` and `%` for its own
test('a user whose name could be read as more than a name gets no rule', async function (t) {
    const machine = machine_make(t, {});
    const names = ['', 'me"', 'me", RUN+="/bin/sh -c id', 'me"\nKERNEL=="sda", OWNER="me', 'me\n', '$env{ID}', '%k', 'me you', 'me\\', '-u', '1000', '../me', 'me;id', 'me,you', 'домен'];
    for (const name of names) {
        assert.throws(() => agent_device_open.rule_text(name), /is no name a rule of udev's can hold/, JSON.stringify(name));
        await assert.rejects(agent_device_open(machine.options, name, {device: '/dev/kvm'}), /is no name a rule of udev's can hold/);
    }
    for (const name of ['user', '_apt', 'Greta', 'svc-app', 'app.one', 'user_1']) {
        assert.ok(agent_device_open.rule_text(name).includes(`OWNER="${name}"`));
    }
    await assert.rejects(agent_device_open(machine.options, 'nobody-of-that-name', {device: '/dev/kvm'}), {message: 'no user named nobody-of-that-name is on this machine'});
    assert.deepStrictEqual([fs.existsSync(path.join(machine.base, '/etc')), machine.asked()], [false, []], 'nothing was written or run');
});

test('no other device is opened, whatever it is named as', async function (t) {
    const machine = machine_make(t, {});
    for (const device of ['/dev/sda', '/dev/../dev/kvm', '/dev/kvm/', 'kvm', '/dev/kvm,/dev/mem', ['/dev/kvm'], '', null, undefined, {}]) {
        await assert.rejects(agent_device_open(machine.options, USER, {device}), /^Error: an app is given \/dev\/kvm alone, not /, JSON.stringify(device));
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

// A machine under a folder: a /dev/kvm that is this user's, and a udevadm that keeps what it was
// asked, `trigger` what it does then
function machine_make(t, {trigger = 'exit 0'})
{
    const base = fs.mkdtempSync(path.join(os.tmpdir(), 'agent-device-open-'));
    t.after(() => fs.rmSync(base, {recursive: true, force: true}));
    for (const dir of ['/dev', '/usr/bin']) {
        fs.mkdirSync(path.join(base, dir), {recursive: true});
    }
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
