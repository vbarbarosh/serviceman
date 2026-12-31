// The sections a token's rights are given by on the Tokens page, each at one of its levels at a time. Every
// right serviceman has is in one of them (control_route_right.RIGHTS), in the order the page shows them one by
// one (token_rights).
//
//     rights    the section's rights
//     under     a right and those that hold it too: files holds files_read, terminals the fenced ones
//     levels    [{value, label, rights, said}], the least first: the rights it gives, and in a sentence what
//               whoever holds the token may then do; the sentences of Files, and of terminals fenced, go on
//               with its folders (token_section_said). A level that keeps the token to the apps it makes, or to
//               none, says so in apps_own. None of the apps says how Create and Write differ, which their names
//               do not: people looked for that before they pressed either
const token_sections = [
    {
        value: 'machines',
        label: 'Machines',
        rights: ['status', 'metrics', 'processes', 'ports', 'disks', 'packages', 'containers', 'vulnerabilities'],
        under: {},
        levels: [
            {value: 'none', label: 'None', rights: [], said: 'It sees nothing of what runs on them.'},
            {value: 'read', label: 'Read', rights: ['status', 'metrics', 'processes', 'ports', 'disks', 'packages', 'containers', 'vulnerabilities'], said: 'It sees what runs on them.'},
        ],
    },
    {
        value: 'files',
        label: 'Files',
        rights: ['files_read', 'files'],
        under: {files_read: ['files']},
        levels: [
            {value: 'none', label: 'None', rights: [], said: 'It sees no files.'},
            {value: 'read', label: 'Read', rights: ['files_read'], said: 'It reads files in'},
            {value: 'write', label: 'Write', rights: ['files'], said: 'It reads and changes files in'},
        ],
    },
    {
        value: 'terminals',
        label: 'Terminals',
        rights: ['terminals_fenced', 'terminals'],
        under: {terminals_fenced: ['terminals']},
        levels: [
            {value: 'none', label: 'None', rights: [], said: 'It opens no terminal.'},
            {value: 'fenced', label: 'Fenced', rights: ['terminals_fenced'], said: 'It opens a terminal that sees'},
            {value: 'write', label: 'Write', rights: ['terminals'], said: 'It opens a terminal there, and can do anything in it.'},
        ],
    },
    {
        value: 'apps',
        label: 'Apps',
        rights: ['apps_read', 'apps', 'app_folders', 'versions'],
        under: {apps_read: ['apps', 'app_folders']},
        levels: [
            {value: 'none', label: 'None', rights: [], said: 'It sees no apps. With Create it puts up its own, with Write it changes yours too.'},
            {value: 'read', label: 'Read', rights: ['apps_read'], said: 'It sees the apps and their addresses.'},
            {value: 'create', label: 'Create', rights: ['apps', 'app_folders'], apps_own: true, said: 'It puts up its own apps, updates and removes them. Yours it cannot touch.'},
            {value: 'write', label: 'Write', rights: ['apps', 'app_folders', 'versions'], apps_own: false, said: 'It puts apps up, and updates and removes any app, yours too.'},
        ],
    },
    {
        value: 'forwards',
        label: 'Forwards',
        rights: ['forwards_read', 'forwards'],
        under: {forwards_read: ['forwards']},
        levels: [
            {value: 'none', label: 'None', rights: [], said: 'It opens no way from one machine to another.'},
            {value: 'read', label: 'Read', rights: ['forwards_read'], said: 'It sees the ways from one machine to a program on another.'},
            {value: 'write', label: 'Write', rights: ['forwards'], said: 'It opens a way from one machine to a program on another.'},
        ],
    },
];

export default token_sections;
