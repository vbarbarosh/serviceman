const fs = require('fs');
const path = require('path');

// Where linux says what a machine is made of, and the names of what is on PCI
const RE_HARDWARE = /^\/(sys\/|run\/udev\/|usr\/share\/(misc|hwdata)\/pci\.ids|proc\/(asound|cpuinfo|device-tree|driver|meminfo|swaps)(\/|$))/;

// Loaded before anything else (`node --require`), what an agent reads of its machine's hardware is the
// machine laid out in the folder that SERVICEMAN_TEST_HARDWARE names (hardware_make), whatever the
// computer the tests run on is
if (process.env.SERVICEMAN_TEST_HARDWARE !== undefined) {
    for (const name of ['readFile', 'readdir', 'readlink', 'realpath']) {
        const real = fs.promises[name];
        fs.promises[name] = function (file, ...rest) {
            const is_hardware = (typeof file === 'string') && RE_HARDWARE.test(file);
            return real.call(fs.promises, is_hardware ? path.join(process.env.SERVICEMAN_TEST_HARDWARE, file) : file, ...rest);
        };
    }
}

// What an agent's process is given to be that machine
function hardware_stand_in(dir)
{
    return {NODE_OPTIONS: `--require ${__filename}`, SERVICEMAN_TEST_HARDWARE: dir};
}

module.exports = hardware_stand_in;
