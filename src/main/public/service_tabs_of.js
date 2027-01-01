import service_tab_allowed from './service_tab_allowed.js';

// The tabs a service's page has, each in one place whatever state the service is in: an image's
// Files and Shell are disabled until it runs. A folder of files and an app already running never
// have some of them: those are left out.
//
//     view   a service of the status: {type: 'docker', phase: 'stopped', …}
//     tabs   [{key: 'shell', label: 'Shell', …}, …]
//     ->     [{key: 'shell', label: 'Shell', …, disabled: true}, …]
function service_tabs_of(view, tabs)
{
    return tabs.map(v => Object.assign({}, v, {disabled: (service_tab_allowed(view, v.key) === false)})).filter(v => (v.disabled === false) || (view.type === 'docker'));
}

export default service_tabs_of;
