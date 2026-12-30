const fs = require('fs');

const KVM = '/dev/kvm';

// Loaded before anything else (`node --require`), or required by a test, /dev/kvm is the file that
// SERVICEMAN_TEST_KVM names, whatever the computer the tests run on has: open where this user may
// read and write that file, closed where not, and none where it is not there or none is named.
for (const name of ['accessSync', 'openSync', 'statSync']) {
    const real = fs[name];
    fs[name] = function (file, ...rest) {
        return real.call(fs, (file === KVM) ? (process.env.SERVICEMAN_TEST_KVM || '/nowhere/kvm') : file, ...rest);
    };
}

// What an agent's process is given to see that file as its /dev/kvm
function kvm_stand_in(file)
{
    return {NODE_OPTIONS: `--require ${__filename}`, SERVICEMAN_TEST_KVM: file};
}

module.exports = kvm_stand_in;
