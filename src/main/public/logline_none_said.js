// What a service's Logs tab says when Logline has no line of it: that its machine sends none
// there, where that is why, or only that there was none. What a plain program prints goes to
// serviceman, not from its machine to Logline: nothing on the machine's Logs tab would send it.
//
//     service    a service of the status
//     remotes    the machines' views, as the status has them
//     span       'the last 24 hours'
function logline_none_said(service, remotes, span)
{
    const sent = (service.type === 'docker') || (service.app_folder !== null);
    const silent = remotes.find(v => sent && service.remotes.includes(v.name) && (v.logline.logs !== 'all'));
    if (silent !== undefined) {
        return `${silent.title || silent.name} sends no logs to Logline: its own Logs tab turns that on.`;
    }
    return `Logline has no line from ${service.title || service.name} in ${span}.`;
}

export default logline_none_said;
