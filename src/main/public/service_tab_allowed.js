// Whether a service shows a tab. The files and a shell of a program on its machine, of a docker
// service inside its container while it runs. Its Overview and its Logs always.
//
//     view     a service of the status: {type: 'shell', phase: 'running', …}
//     tab      'overview', 'logs', 'files', 'shell'
//     ->       true or false
function service_tab_allowed(view, tab)
{
    if ((tab === 'files') || (tab === 'shell')) {
        return (view.type === 'shell') || ((view.type === 'docker') && (view.phase === 'running'));
    }
    return true;
}

export default service_tab_allowed;
