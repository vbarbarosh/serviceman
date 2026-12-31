import service_prints from './service_prints.js';

// Whether a service shows a tab. Its Overview only for one that prints lines of its own
// (service_prints), which are what it shows. The files and a shell of a program on its machine,
// of a docker service inside its container while it runs. Logs, Settings and Data always.
//
//     view     a service of the status: {type: 'shell', phase: 'running', …}
//     tab      'overview', 'logs', 'settings', 'files', 'data', 'shell'
//     ->       true or false
function service_tab_allowed(view, tab)
{
    if (tab === 'overview') {
        return service_prints(view);
    }
    if ((tab === 'files') || (tab === 'shell')) {
        return (view.type === 'shell') || ((view.type === 'docker') && (view.phase === 'running'));
    }
    return true;
}

export default service_tab_allowed;
