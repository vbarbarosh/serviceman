// The sections a token's rights are given by on the Tokens page, each at one of its levels at a time. Every
// right serviceman has is in one of them (control_route_right.RIGHTS), in the order the page shows them one by
// one (token_rights).
//
//     rights    the section's rights
//     under     a right and those that hold it too: files holds files_read, terminals the fenced ones
//     levels    [{value, label, rights, said}], the least first: the rights it gives, and in a few words what
//               whoever holds the token may then do, never more or less than the rights give; those of Files,
//               and of terminals fenced, go on with its folders (token_section_said). A level that keeps the
//               token to the apps it makes, or to none, says so in apps_own
const token_sections = [
    {
        value: 'machines',
        label: 'Machines',
        rights: ['status', 'metrics', 'processes', 'ports', 'disks', 'packages', 'containers', 'vulnerabilities'],
        under: {},
        levels: [
            {value: 'none', label: 'None', rights: [], said: 'No access'},
            {value: 'read', label: 'Read', rights: ['status', 'metrics', 'processes', 'ports', 'disks', 'packages', 'containers', 'vulnerabilities'], said: 'Read-only'},
        ],
    },
    {
        value: 'files',
        label: 'Files',
        rights: ['files_read', 'files'],
        under: {files_read: ['files']},
        levels: [
            {value: 'none', label: 'None', rights: [], said: 'No access'},
            {value: 'read', label: 'Read', rights: ['files_read'], said: 'Read-only'},
            {value: 'write', label: 'Write', rights: ['files'], said: 'Read-write'},
        ],
    },
    {
        value: 'terminals',
        label: 'Terminals',
        rights: ['terminals_fenced', 'terminals'],
        under: {terminals_fenced: ['terminals']},
        levels: [
            {value: 'none', label: 'None', rights: [], said: 'No access'},
            {value: 'fenced', label: 'Sandboxed', rights: ['terminals_fenced'], said: 'Sandboxed'},
            {value: 'write', label: 'Write', rights: ['terminals'], said: 'Full shell: full control of the machine'},
        ],
    },
    {
        value: 'apps',
        label: 'Apps',
        rights: ['apps_read', 'apps', 'app_folders', 'versions'],
        under: {apps_read: ['apps', 'app_folders']},
        levels: [
            {value: 'none', label: 'None', rights: [], said: 'No access'},
            {value: 'read', label: 'Read', rights: ['apps_read'], said: 'Read-only: names, addresses'},
            {value: 'create', label: 'Create', rights: ['apps', 'app_folders'], apps_own: true, said: 'Read-write: own apps'},
            {value: 'write', label: 'Write', rights: ['apps', 'app_folders', 'versions'], apps_own: false, said: 'Read-write: all pages, sockets, app folders'},
        ],
    },
    {
        value: 'forwards',
        label: 'Forwards',
        rights: ['forwards_read', 'forwards'],
        under: {forwards_read: ['forwards']},
        levels: [
            {value: 'none', label: 'None', rights: [], said: 'No access'},
            {value: 'read', label: 'Read', rights: ['forwards_read'], said: 'Read-only'},
            {value: 'write', label: 'Write', rights: ['forwards'], said: 'Read-write: between its machines'},
        ],
    },
];

export default token_sections;
