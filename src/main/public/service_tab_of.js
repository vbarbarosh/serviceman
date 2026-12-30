import service_tab_allowed from './service_tab_allowed.js';

// The tab a service's page shows for the one picked: that one where the service has it, its
// Overview where it does not. The pick stays as it was, so the next service that has the tab opens
// on it.
//
//     view     a service of the status: {type: 'files', …}
//     picked   the tab picked: 'shell'
//     ->       'overview'
function service_tab_of(view, picked)
{
    return service_tab_allowed(view, picked) ? picked : 'overview';
}

export default service_tab_of;
