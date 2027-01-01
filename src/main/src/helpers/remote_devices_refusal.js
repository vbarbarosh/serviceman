const program_devices = require('../../../helpers/program_devices');
const remote_call = require('./remote_call');

// Why a machine cannot give a program run in an image these devices of its own, in words, or ''
// when it can: said before anything is sent there, moved there or started there. A machine that
// said no in its last beat is asked once more, since it may have been opened since. A video card is
// never why: what computes on one runs without it too.
async function remote_devices_refusal(app, remote, devices = [])
{
    const needs = program_devices.needs_of(devices);
    if (refusal_of(remote, remote.state.resources.devices, needs) === '') {
        return '';
    }
    return refusal_of(remote, (await remote_call(app, remote, 'resources')).devices, needs);
}

function refusal_of(remote, here, devices)
{
    if (devices.length === 0) {
        return '';
    }
    if ((here === undefined) || (here === null)) {
        return `Agent on ${remote.name} is outdated`;
    }
    const device = devices.find(v => (here[v] !== 'open'));
    if (device === undefined) {
        return '';
    }
    if (here[device] === undefined) {
        return `No ${device} on ${remote.name}`;
    }
    return `${device} disabled on ${remote.name}`;
}

module.exports = remote_devices_refusal;
