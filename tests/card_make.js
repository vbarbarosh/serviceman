const fs = require('fs');
const path = require('path');

// A folder that stands for a machine's root where its video cards are looked for: their nodes, and
// what drives each, as linux has them (kvm_stand_in, or the base of program_devices.gpu_nodes_read)
//
//     cards   {renderD128: {driver: 'amdgpu', mode: 0o660}}, driver null for a node nothing drives
//     kfd     the mode of /dev/kfd, or null for none
function card_make(dir, cards, kfd = null)
{
    fs.rmSync(dir, {recursive: true, force: true});
    for (const folder of ['dev/dri', 'sys/class/drm', 'sys/bus/pci/drivers']) {
        fs.mkdirSync(path.join(dir, folder), {recursive: true});
    }

    // The screen's node, beside them on any machine: it is nobody's to be given
    node_make(path.join(dir, 'dev/dri/card0'), 0o666);
    for (const name of Object.keys(cards)) {
        const device = path.join(dir, 'sys/class/drm', name, 'device');
        node_make(path.join(dir, 'dev/dri', name), cards[name].mode);
        fs.mkdirSync(device, {recursive: true});
        if (cards[name].driver !== null) {
            const driver = path.join(dir, 'sys/bus/pci/drivers', cards[name].driver);
            fs.mkdirSync(driver, {recursive: true});
            fs.symlinkSync(driver, path.join(device, 'driver'));
        }
    }
    if (kfd !== null) {
        node_make(path.join(dir, 'dev/kfd'), kfd);
    }
    return dir;
}

function node_make(file, mode)
{
    fs.writeFileSync(file, '');
    fs.chmodSync(file, mode);
}

module.exports = card_make;
