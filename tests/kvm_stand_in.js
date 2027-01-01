const fs = require('fs');
const path = require('path');

const KVM = '/dev/kvm';

// Where a machine has its video card: the nodes, and what drives each
const RE_CARD = /^(\/dev\/dri|\/dev\/kfd|\/sys\/class\/drm)(\/|$)/;

// Loaded before anything else (`node --require`), or required by a test, /dev/kvm is the file that
// SERVICEMAN_TEST_KVM names, whatever the computer the tests run on has: open where this user may
// read and write that file, closed where not, and none where it is not there or none is named. Its
// video card is the same way the one in the folder that SERVICEMAN_TEST_CARD names (card_make), of
// which a container sees the nodes it was given, SERVICEMAN_TEST_CARD_NODES.
for (const name of ['accessSync', 'existsSync', 'openSync', 'readdirSync', 'realpathSync', 'statSync']) {
    const real = fs[name];
    fs[name] = Object.assign(function (file, ...rest) {
        return real.call(fs, file_of(file), ...rest);
    }, real);
}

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
    if ((typeof file !== 'string') || (RE_CARD.test(file) === false)) {
        return file;
    }
    const nodes = process.env.SERVICEMAN_TEST_CARD_NODES;
    const is_seen = (nodes === undefined) || nodes.split(',').includes(file);
    return path.join((is_seen && process.env.SERVICEMAN_TEST_CARD) || '/nowhere', file);
}

module.exports = kvm_stand_in;
