const card_make = require('./card_make');
const fs = require('fs');
const path = require('path');

// The driver this machine runs, where a test names none
const VERSION = '550.54.14';

// The same folder as card_make's with an NVIDIA card in it, its driver running and NVIDIA's toolkit
// installed: what linux says of the card, what the driver and the toolkit put on the machine, and the
// toolkit's file
//
//     cards   the other cards, as card_make has them
//     given   {version, files}: the driver's version, and files in place of the toolkit's own one,
//             {'/etc/cdi/nvidia.yaml': text}, {} for none
function nvidia_make(dir, cards = {}, {version = VERSION, files = {'/var/run/cdi/nvidia.yaml': nvidia_make.cdi_text(version)}} = {})
{
    card_make(dir, cards);
    fs.mkdirSync(path.join(dir, 'sys/bus/pci/drivers/nvidia/0000:01:00.0'), {recursive: true});
    const all = {
        '/sys/bus/pci/drivers/nvidia/bind': '',
        '/sys/module/nvidia/version': `${version}\n`,
        '/dev/nvidia0': '',
        '/dev/nvidiactl': '',
        '/usr/bin/nvidia-cdi-hook': '',
        [`/usr/lib/x86_64-linux-gnu/libcuda.so.${version}`]: '',
        ...files,
    };
    for (const file of Object.keys(all)) {
        fs.mkdirSync(path.dirname(path.join(dir, file)), {recursive: true});
        fs.writeFileSync(path.join(dir, file), all[file]);
    }
    return dir;
}

// The file as the toolkit's 1.20 writes it, with one library in place of fifty. Its 1.20.2 has one
// mount more, of /dev/null
nvidia_make.cdi_text = function (version = VERSION, more = '') {
    return `---
cdiVersion: 0.5.0
kind: nvidia.com/gpu
devices:
    - name: "0"
      containerEdits:
        deviceNodes:
            - path: /dev/nvidia0
    - name: all
      containerEdits:
        deviceNodes:
            - path: /dev/nvidia0
containerEdits:
    env:
        - NVIDIA_VISIBLE_DEVICES=void
    deviceNodes:
        - path: /dev/nvidiactl
    hooks:
        - hookName: createContainer
          path: /usr/bin/nvidia-cdi-hook
          args:
            - nvidia-cdi-hook
            - create-symlinks
            - --link
            - libcuda.so.1::/usr/lib/x86_64-linux-gnu/libcuda.so
    mounts:
        - hostPath: /usr/lib/x86_64-linux-gnu/libcuda.so.${version}
          containerPath: /usr/lib/x86_64-linux-gnu/libcuda.so.${version}
          options:
            - ro
            - nosuid
            - nodev
            - rbind
            - rprivate
${more}`;
};

nvidia_make.VOID = `        - hostPath: /dev/null
          containerPath: /var/run/nvidia-container-devices/void
          options:
            - ro
            - nosuid
            - nodev
            - bind
`;

module.exports = nvidia_make;
