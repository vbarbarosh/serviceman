// What an app's own name has after it, beside serviceman's own name in its config, as serviceman names
// a new app (app_files_hosts): localhost for serviceman.localhost, wherever the page was opened from
//
//     state   the status
function apps_suffix(state)
{
    const {control} = state;
    const host = ((control === undefined) || (control === null) || (typeof control.host !== 'string')) ? 'localhost' : control.host;
    const at = host.indexOf('.');
    return (at === -1) ? host : host.slice(at + 1);
}

export default apps_suffix;
