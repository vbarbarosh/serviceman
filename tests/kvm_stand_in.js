const fs = require('fs');
const path = require('path');

const KVM = '/dev/kvm';

// Where a machine has its video card: the nodes, what drives each, and NVIDIA's driver
const RE_CARD = /^(\/dev\/dri|\/dev\/kfd|\/sys\/class\/drm|\/sys\/bus\/pci\/drivers\/nvidia|\/sys\/module\/nvidia)(\/|$)/;

// And what gives one of NVIDIA's to a container: its driver, its nodes, its libraries and CDI files
const RE_NVIDIA = /^(\/dev\/nvidia\w+|\/etc\/cdi|\/sys\/bus\/pci\/drivers\/nvidia|\/sys\/module\/nvidia|\/usr\/bin\/nvidia-cdi-hook|\/usr\/lib\/x86_64-linux-gnu\/libcuda\.so[.\d]*|\/var\/run\/cdi)(\/|$)/;
const NVIDIA = 'nvidia.com/gpu=all';

// Loaded before anything else (`node --require`), or required by a test, /dev/kvm is the file that
// SERVICEMAN_TEST_KVM names, whatever the computer the tests run on has: open where this user may
// read and write that file, closed where not, and none where it is not there or none is named. Its
// video card is the same way the one in the folder that SERVICEMAN_TEST_CARD names (card_make), of
// which a container sees the nodes it was given, SERVICEMAN_TEST_CARD_NODES: NVIDIA's by the name that
// stands for all it has. What is read of it beside a program's work, as a card is asked how busy it is,
// is told in the file SERVICEMAN_TEST_CARD_READS names: the time and the file, a line each.
for (const name of ['accessSync', 'existsSync', 'openSync', 'readFileSync', 'readdirSync', 'realpathSync', 'statSync']) {
    const real = fs[name];
    fs[name] = Object.assign(function (file, ...rest) {
        return real.call(fs, file_of(file), ...rest);
    }, real);
}

const read_real = fs.promises.readFile;
fs.promises.readFile = function (file, ...rest) {
    const reads = process.env.SERVICEMAN_TEST_CARD_READS;
    if ((reads !== undefined) && (file_of(file) !== file)) {
        fs.appendFileSync(reads, `${Date.now()} ${file}\n`);
    }
    return read_real.call(fs.promises, file_of(file), ...rest);
};

// What an agent's process is given to see that file as its /dev/kvm, and that folder's card as its own
function kvm_stand_in(file, card = '')
{
    return {NODE_OPTIONS: `--require ${__filename}`, SERVICEMAN_TEST_KVM: file, SERVICEMAN_TEST_CARD: card};
}

function file_of(file)
{
    if (file === KVM) {
        return process.env.SERVICEMAN_TEST_KVM || '/nowhere/kvm';
    }
    const is_nvidia = (typeof file === 'string') && RE_NVIDIA.test(file);
    if ((typeof file !== 'string') || ((RE_CARD.test(file) || is_nvidia) === false)) {
        return file;
    }
    const nodes = process.env.SERVICEMAN_TEST_CARD_NODES;
    const is_seen = (nodes === undefined) || nodes.split(',').includes(is_nvidia ? NVIDIA : file);
    return path.join((is_seen && process.env.SERVICEMAN_TEST_CARD) || '/nowhere', file);
}

module.exports = kvm_stand_in;
