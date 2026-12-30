const remote_call = require('./remote_call');

// Why a machine cannot give a program run in an image these devices of its own, in words, or ''
// when it can: said before anything is sent there, moved there or started there. A machine that
// said no in its last beat is asked once more, since it may have been opened since.
async function remote_devices_refusal(app, remote, devices = [])
{
    if (refusal_of(remote, remote.state.resources.devices, devices) === '') {
        return '';
    }
    return refusal_of(remote, (await remote_call(app, remote, 'resources')).devices, devices);
}

function refusal_of(remote, here, devices)
{
    if (devices.length === 0) {
        return '';
    }
    if ((here === undefined) || (here === null)) {
        return `${remote.name} has an agent from before an app was given a device: it updates itself within a minute, and its page says how it stands`;
    }
    const device = devices.find(v => (here[v] !== 'open'));
    if (device === undefined) {
        return '';
    }
    if (here[device] === undefined) {
        return `${remote.name} has no ${device}`;
    }
    return `${remote.name} keeps ${device} closed to ${remote.state.resources.user}, who runs its agent: the page of ${remote.name} opens it, or says how`;
}

module.exports = remote_devices_refusal;
