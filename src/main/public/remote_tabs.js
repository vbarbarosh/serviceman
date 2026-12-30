// A machine's tabs: those its row shows (main), and the rest under More ▾; online true for
// those its agent must answer, false for Install, which is for a machine not linked
const REMOTE_TABS = [
    {key: 'overview', label: 'Overview', main: true, icon: '<rect x="4" y="4" width="7" height="7" rx="1"/><rect x="13" y="4" width="7" height="7" rx="1"/><rect x="4" y="13" width="7" height="7" rx="1"/><rect x="13" y="13" width="7" height="7" rx="1"/>'},
    {key: 'services', label: 'Services', main: true, icon: '<rect x="3" y="4" width="18" height="7" rx="2"/><rect x="3" y="13" width="18" height="7" rx="2"/>'},
    {key: 'databases', label: 'Databases', main: true, icon: '<ellipse cx="12" cy="5.5" rx="7.5" ry="2.5"/><path d="M4.5 5.5v13c0 1.4 3.4 2.5 7.5 2.5s7.5-1.1 7.5-2.5v-13"/><path d="M4.5 12c0 1.4 3.4 2.5 7.5 2.5s7.5-1.1 7.5-2.5"/>'},
    {key: 'files', label: 'Files', main: true, online: true, icon: '<path d="M3 7a1 1 0 0 1 1-1h5l2 2h9a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z"/>'},
    {key: 'shell', label: 'Shell', main: true, online: true, icon: '<path d="M5 7l5 5-5 5"/><path d="M13 17h6"/>'},
    {key: 'logs', label: 'Logs', main: true, icon: '<path d="M4 6h16M4 11h11M4 16h16M4 21h8"/>'},
    {key: 'settings', label: 'Settings', main: true, icon: '<path d="M4 20h4L19.5 8.5a2.1 2.1 0 0 0-3-3L5 17z"/><path d="M13.5 6.5l4 4"/>'},
    {key: 'configure', label: 'Configure', main: false, icon: '<path d="M4 8h9M17 8h3M4 16h3M11 16h9"/><circle cx="15" cy="8" r="2"/><circle cx="9" cy="16" r="2"/>'},
    {key: 'docker', label: 'Docker', main: false, online: true, icon: '<path d="M3 12h18v2a7 7 0 0 1-7 7H9a6 6 0 0 1-6-6z"/><path d="M6 9h3v3H6zM10 9h3v3h-3zM14 9h3v3h-3zM10 5h3v3h-3z"/>'},
    {key: 'firewall', label: 'Firewall', main: false, online: true, icon: '<path d="M12 3l8 3v6c0 4.5-3.4 8.3-8 9-4.6-.7-8-4.5-8-9V6z"/><path d="M9 12l2 2 4-4"/>'},
    {key: 'processes', label: 'Processes', main: false, online: true, icon: '<path d="M4 6h16M9 12h11M14 18h6"/><path d="M5 6v12h4"/>'},
    {key: 'disks', label: 'Disks', main: false, online: true, icon: '<ellipse cx="12" cy="6" rx="8" ry="3"/><path d="M4 6v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"/>'},
    {key: 'packages', label: 'Packages', main: false, online: true, icon: '<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/><path d="M4 7.5l8 4.5 8-4.5M12 12v9"/>'},
    {key: 'vulnerabilities', label: 'Vulnerabilities', main: false, online: true, icon: '<path d="M12 3l8 3v6c0 4.5-3.4 7.7-8 9-4.6-1.3-8-4.5-8-9V6z"/><path d="M12 8v5M12 16v.5"/>'},
    {key: 'install', label: 'Install', main: false, online: false, icon: '<path d="M12 4v11M7 11l5 5 5-5"/><path d="M5 20h14"/>'},
];

export default REMOTE_TABS;
