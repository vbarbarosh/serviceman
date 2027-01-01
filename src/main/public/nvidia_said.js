const NVIDIA = 'nvidia.com/gpu=all';

// NVIDIA's own lines for apt, without a version, so that run again they bring the newest. Since 1.18
// the toolkit writes the card's file by itself: as it is installed, with a new driver, at each start
const TOOLKIT = [
    'curl -fsSL https://nvidia.github.io/libnvidia-container/gpgkey | sudo gpg --dearmor --yes -o /usr/share/keyrings/nvidia-container-toolkit-keyring.gpg',
    'curl -fsSL https://nvidia.github.io/libnvidia-container/stable/deb/nvidia-container-toolkit.list | sed \'s#deb https://#deb [signed-by=/usr/share/keyrings/nvidia-container-toolkit-keyring.gpg] https://#g\' | sudo tee /etc/apt/sources.list.d/nvidia-container-toolkit.list',
    'sudo apt-get update',
    'sudo apt-get install -y nvidia-container-toolkit',
    'sudo systemctl restart nvidia-cdi-refresh',
];

// The toolkit writes to /var/run/cdi, and podman 5.1 to 5.5 reads /etc/cdi alone
const TOOLKIT_PODMAN = TOOLKIT.concat(['sudo mkdir -p /etc/cdi', 'sudo ln -sf /var/run/cdi/nvidia.yaml /etc/cdi/nvidia.yaml']);
const CDI = ['sudo nvidia-ctk runtime configure --runtime=docker --cdi.enabled', 'sudo systemctl restart docker'];

// How the NVIDIA card of a machine stands to its apps, by what its agent says it lacks (nvidia_lacks), and
// the lines that mend it there: {said, title, warning, lines}, null for no such card
//
//     title     a word more for a tooltip, or null
//     warning   what the lines stop, or ''
//     lines     [] where none helps
function nvidia_said(machine)
{
    const stands = (machine.gpu_nodes || {})[NVIDIA];
    const is_podman = (machine.docker || '').startsWith('podman');
    const lines = is_podman ? TOOLKIT_PODMAN : TOOLKIT;
    if (stands === undefined) {
        return null;
    }
    if (stands === 'open') {
        return {said: 'Available', title: null, warning: '', lines: []};
    }
    switch (machine.nvidia_lacks) {
    case 'engine':
        return {said: is_podman ? 'Podman 4.1 required' : 'Docker 25 required', title: null, warning: '', lines: []};
    case 'toolkit':
        return {said: 'NVIDIA Container Toolkit missing', title: 'No CDI file found', warning: '', lines};
    case 'file':
        return {said: 'CDI file outdated', title: 'After a driver update, restart the machine first', warning: '', lines};
    case 'cdi':
        return {said: 'CDI disabled', title: null, warning: 'Stops running containers', lines: CDI};
    default:
        return {said: 'Unavailable', title: null, warning: '', lines: []};
    }
}

nvidia_said.NVIDIA = NVIDIA;

export default nvidia_said;
