const agent_shell = require('./agent_shell');
const fs = require('fs');
const path = require('path');
const program_devices = require('../../helpers/program_devices');

const TIMEOUT_MS = 20000;
const UDEVADM = ['/usr/bin/udevadm', '/bin/udevadm', '/sbin/udevadm'];

// How each device is opened: the file of its rules, named to be read after the system's own, whose
// 50-udev-default.rules gives /dev/kvm to root and to the group kvm, and a video card to root and to
// the group render; the rules; what udev is told to look at again; and, for whoever reads the file,
// what opens by it and the nodes that go back to root. Of a card that is its node to compute on, never
// the screen's, and /dev/kfd, which AMD's ROCm computes through.
const RULE_BY_DEVICE = {
    '/dev/kvm': {
        file: '/etc/udev/rules.d/90-serviceman-kvm.rules',
        lines: ['KERNEL=="kvm", SUBSYSTEM=="misc", OWNER="<user>", OPTIONS+="static_node=kvm"'],
        trigger: ['--name-match=kvm'],
        opens: '/dev/kvm',
        nodes: '/dev/kvm',
    },
    gpu: {
        file: '/etc/udev/rules.d/90-serviceman-card.rules',
        lines: ['KERNEL=="renderD*", SUBSYSTEM=="drm", OWNER="<user>"', 'KERNEL=="kfd", SUBSYSTEM=="kfd", OWNER="<user>"'],
        trigger: ['--subsystem-match=drm', '--subsystem-match=kfd', '--sysname-match=renderD*', '--sysname-match=kfd'],
        opens: 'the video card',
        nodes: '/dev/dri/renderD* /dev/kfd',
    },
};

// A user as useradd makes one. The name goes into a rule udev reads as root, between quotes, where a
// quote would end it and `$` and `%` stand for something of udev's own.
const RE_USER = /^[A-Za-z_][A-Za-z0-9_.-]*$/;

// Opens a device of this machine to `user`, who runs the agent, as root: a rule of udev's that a
// person can read and take away, which holds after a restart too, and udev told to read it and to
// look at the device again. The user is made its owner, and is not put into its group: a program
// that runs already, the agent, never learns of a new group. A rule that changed nothing is taken
// out again.
//
//     params  {device: '/dev/kvm'}, or 'gpu', the video card
//     ->      {device, user, file}
async function agent_device_open(options, user, params)
{
    const device = params.device;
    if (program_devices.DEVICES.includes(device) === false) {
        throw new Error(`an app is given ${program_devices.DEVICES.join(' or ')} alone, not ${JSON.stringify(device)}`);
    }
    const base = (options.security_root_dir === undefined) ? '' : options.security_root_dir;
    const text = rule_text(user, device);
    const {opens, trigger} = RULE_BY_DEVICE[device];
    const id = await agent_shell(['id', '-u', user], {timeout: TIMEOUT_MS});
    if (id.ok === false) {
        throw new Error(`no user named ${user} is on this machine`);
    }
    const nodes = (device === 'gpu') ? Object.keys(program_devices.gpu_nodes_read(null, base)).filter(v => (v !== program_devices.NVIDIA)) : [device].filter(v => fs.existsSync(path.join(base, v)));
    if (nodes.length === 0) {
        throw new Error((device === 'gpu') ? 'this machine has no video card for an app' : `this machine has no ${device}`);
    }
    const udevadm = UDEVADM.map(v => path.join(base, v)).find(v => fs.existsSync(v));
    if (udevadm === undefined) {
        throw new Error(`no udevadm is on this machine, so no rule of udev's opens ${opens} here`);
    }
    const file = path.join(base, RULE_BY_DEVICE[device].file);
    const before = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null;
    fs.mkdirSync(path.dirname(file), {recursive: true});
    fs.writeFileSync(file, text, {mode: 0o644});
    try {
        await udev_ask(udevadm, ['control', '--reload']);
        await udev_ask(udevadm, ['trigger'].concat(trigger));

        // Back once udev did what it was asked; whether it did is read off the device
        await agent_shell([udevadm, 'settle'], {timeout: TIMEOUT_MS});
        const closed = nodes.find(v => (fs.statSync(path.join(base, v)).uid !== Number(id.stdout)));
        if (closed !== undefined) {
            throw new Error(`udev read the rule, and ${closed} is still not ${user}'s`);
        }
    }
    catch (error) {
        if (before === null) {
            fs.rmSync(file, {force: true});
        }
        else {
            fs.writeFileSync(file, before, {mode: 0o644});
        }
        await agent_shell([udevadm, 'control', '--reload'], {timeout: TIMEOUT_MS});
        throw new Error(`${error.message}; the rule is taken out again`);
    }
    return {device, user, file: RULE_BY_DEVICE[device].file};
}

function rule_text(user, device)
{
    const {lines, opens, nodes} = RULE_BY_DEVICE[device];
    if (RE_USER.test(user) === false) {
        throw new Error(`${JSON.stringify(user)}, who runs the agent, is no name a rule of udev's can hold: write it there by hand, with the user's number`);
    }
    return [
        `# Written by serviceman: ${user}, who runs its agent here, may open ${opens},`,
        '# and so may an app that is given it. To undo it, delete this file and run',
        '#     udevadm control --reload',
        `#     chown root ${nodes}`,
        ...lines.map(v => v.replace('<user>', user)),
        '',
    ].join('\n');
}

async function udev_ask(udevadm, argv)
{
    const answer = await agent_shell([udevadm].concat(argv), {timeout: TIMEOUT_MS});
    if (answer.ok === false) {
        throw new Error(`udevadm ${argv.join(' ')}: ${(answer.stderr || answer.stdout).split('\n')[0] || `it ended with ${answer.code}`}`);
    }
}

agent_device_open.RULE_BY_DEVICE = RULE_BY_DEVICE;
agent_device_open.rule_text = rule_text;

module.exports = agent_device_open;
