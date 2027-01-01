// Every kind of thing the page shows, a page each, in the groups Home lists them in. `menu` is a
// place in the first crumb's menu, the seven it lists in that order. `icon` is the inside of a
// 24x24 stroked svg. Each but Documentation itself has its topic there, at /docs/<key>, which the
// book in its head opens (doc_link): `## <name>` in docs/sections.md.
const CATEGORIES = [
    {key: 'remotes', name: 'Machines', group: 'Run', menu: 3, says: '', icon: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>'},
    {key: 'services', name: 'Services', group: 'Run', menu: 1, says: 'Drop a zip, folder or page to add one', icon: '<rect x="3" y="4" width="18" height="7" rx="2"/><rect x="3" y="13" width="18" height="7" rx="2"/>'},
    {key: 'databases', name: 'Databases', group: 'Run', menu: 2, says: '', icon: '<ellipse cx="12" cy="5.5" rx="7.5" ry="2.5"/><path d="M4.5 5.5v13c0 1.4 3.4 2.5 7.5 2.5s7.5-1.1 7.5-2.5v-13"/><path d="M4.5 12c0 1.4 3.4 2.5 7.5 2.5s7.5-1.1 7.5-2.5"/>'},
    {key: 'boards', name: 'Boards', group: 'Run', menu: 0, says: 'App launcher pages', icon: '<rect x="3" y="4" width="18" height="16" rx="2"/><rect x="6" y="7" width="5" height="4" rx="1"/><rect x="13" y="7" width="5" height="4" rx="1"/><path d="M6 15h12"/>'},
    {key: 'storage', name: 'Storage', group: 'Machines', menu: 0, says: 'Service folders and volumes', icon: '<ellipse cx="12" cy="6" rx="8" ry="3"/><path d="M4 6v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"/>'},
    {key: 'shared-folders', name: 'Shared folders', group: 'Machines', menu: 5, says: 'One encrypted folder on many machines', icon: '<path d="M3 6.5A1.5 1.5 0 0 1 4.5 5H9l2 2h8.5A1.5 1.5 0 0 1 21 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5z"/><path d="M8 13h8M12 10v6"/>'},
    {key: 'mounts', name: 'Mounts', group: 'Machines', menu: 0, says: 'Folders of other machines', icon: '<path d="M2 7.5A1.5 1.5 0 0 1 3.5 6H7l1.5 1.5H10V16H2z"/><path d="M14 9.5A1.5 1.5 0 0 1 15.5 8H19l1.5 1.5H22V18h-8z"/><path d="M10 12h3M11.5 10.5L13 12l-1.5 1.5"/>'},
    {key: 'forwards', name: 'Forwards', group: 'Machines', menu: 0, says: 'Port and socket forwards', icon: '<rect x="2" y="8" width="6" height="8" rx="1"/><rect x="16" y="8" width="6" height="8" rx="1"/><path d="M8 12h7M12 9l3 3-3 3"/>'},
    {key: 'addresses', name: 'Addresses', group: 'Network', menu: 4, says: 'Hostnames and their services', icon: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3z"/>'},
    {key: 'doors', name: 'Domains', group: 'Network', menu: 0, says: 'Public domains per machine', icon: '<path d="M5 21V4a1 1 0 0 1 1-1h12a1 1 0 0 1 1 1v17"/><path d="M3 21h18"/><circle cx="15" cy="12" r="1"/>'},
    {key: 'tailscale', name: 'Tailscale', group: 'Network', menu: 0, says: 'Tailnet name, certificate, apps', icon: '<circle cx="6" cy="6" r="2"/><circle cx="12" cy="6" r="2"/><circle cx="18" cy="6" r="2"/><circle cx="6" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="18" cy="12" r="2"/><circle cx="12" cy="18" r="2"/>'},
    {key: 'authwall', name: 'Authwall', group: 'Network', menu: 0, says: 'Visitor sign-in', icon: '<path d="M12 3l7 3v5c0 4.5-3 8.3-7 10-4-1.7-7-5.5-7-10V6z"/><circle cx="12" cy="10.5" r="2"/><path d="M12 12.5v3.5"/>'},
    {key: 'secrets', name: 'Secrets', group: 'Access', menu: 6, says: 'Shared secret values', icon: '<circle cx="8" cy="15" r="4"/><path d="M11 12l9-9M17 6l3 3M15 8l2 2"/>'},
    {key: 'tokens', name: 'Tokens', group: 'Access', menu: 7, says: 'API access and rights', icon: '<rect x="3" y="7" width="18" height="10" rx="2"/><path d="M7 12h.01M11 12h.01M15 12h2"/>'},
    {key: 'health', name: 'Health', group: 'Monitoring', menu: 0, says: 'Checks, every minute', icon: '<path d="M3 12h4l2.5-6 5 12 2.5-6h4"/>'},
    {key: 'security', name: 'Security', group: 'Monitoring', menu: 0, says: 'Open ports, updates, CVEs', icon: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M9 12l2 2 4-4"/>'},
    {key: 'logline', name: 'Logline', group: 'Monitoring', menu: 0, says: 'Log storage', icon: '<path d="M4 6h16M4 10h16M4 14h10M4 18h7"/><path d="M17 15v6M14.5 18.5L17 21l2.5-2.5"/>'},
    {key: 'load-tests', name: 'Load tests', group: 'Monitoring', menu: 0, says: 'k6 load tests', icon: '<path d="M4 16a8 8 0 1 1 16 0"/><path d="M12 16l4-5"/><path d="M4 20h16"/>'},
    {key: 'map', name: 'Map', group: 'Monitoring', menu: 0, says: 'Hostnames, services, machines', icon: '<circle cx="5" cy="6" r="2.2"/><circle cx="5" cy="18" r="2.2"/><circle cx="19" cy="12" r="2.2"/><path d="M7.2 6.5c5 .5 5 4.5 9.6 5.2M7.2 17.5c5-.5 5-4.5 9.6-5.2"/>'},
    {key: 'config', name: 'Config', group: 'System', menu: 0, says: '', icon: '<path d="M4 20h4L19.5 8.5a2.1 2.1 0 0 0-3-3L5 17z"/><path d="M13.5 6.5l4 4"/>'},
    {key: 'docs', name: 'Documentation', group: 'System', menu: 0, says: '', icon: '<path d="M12 7C10 5.3 7.3 4.5 3 4.5V18c4.3 0 7 .8 9 2.5 2-1.7 4.7-2.5 9-2.5V4.5c-4.3 0-7 .8-9 2.5z"/><path d="M12 7v13.5"/>'},
];

// Home itself: the first page, and the first crumb of every other one
const HOME = {key: 'home', name: 'Home', group: '', menu: 0, says: '', icon: '<path d="M3 11.5L12 4l9 7.5"/><path d="M5.5 9.8V20h13V9.8"/><path d="M10 20v-5.5h4V20"/>'};

export {HOME};
export default CATEGORIES;
