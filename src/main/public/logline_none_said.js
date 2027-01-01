// What a service's Logs tab says when Logline has no line of it: that its machine sends none
// there, where that is why, or only that there was none. What a plain program prints goes to
// serviceman, not from its machine to Logline: nothing on the machine's Logs tab would send it.
//
//     service    a service of the status
//     remotes    the machines' views, as the status has them
function logline_none_said(service, remotes)
{
    const sent = (service.type === 'docker') || (service.app_folder !== null);
    const silent = remotes.find(v => sent && service.remotes.includes(v.name) && (v.logline.logs !== 'all'));
    if (silent !== undefined) {
        return `${silent.title || silent.name}: logs are off`;
    }
    return 'No lines in Logline';
}

export default logline_none_said;
