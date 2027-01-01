// What the Packages module holds and does, for its host to route, check and show: one kind,
// the packages of the remote, and installing what waits for all of them at once. The upgrade
// is a run of minutes: it answers a stream of its lines, is read back while it goes (run), and
// is stopped. Its columns are how a page draws them (items_view): Package never folded,
// Description first and Size last.
const packages_manifest = {
    module: 'packages',
    title: 'Packages',
    kinds: [
        {
            kind: '',
            said: 'an installed package: its name, version, size, whether it was asked for, and the update that waits, if one does',
            id: '[a-z0-9][a-z0-9+.:-]*',
            example: 'openssl',
            read: {right: {right: 'packages', said: 'read the packages'}},
            key: ['name', 'arch'],
            find: 'a package',
            search: ['name', 'section', 'summary'],
            sort: {key: 'name', down: false},
            columns: [
                {key: 'name', label: 'Package', room: 24, as: 'code', sort: true},
                {key: 'version', label: 'Version', room: 30, as: 'code', fold: 4},
                {key: 'size', label: 'Size', room: 9, as: 'bytes', fold: 5, align: 'right', sort: true},
                {key: 'section', label: 'Section', room: 14, fold: 2, muted: true, sort: true},
                {key: 'manual', label: 'Installed', room: 12, as: 'flag', yes: 'manual', no: 'automatic', fold: 3, sort: true},
                {key: 'summary', label: 'Description', fold: 1, wraps: true},
            ],
            commands: [
                {command: 'upgrade', on: 'kind', said: 'install everything that waits', answer: 'stream', run: true},
                {command: 'cancel', on: 'kind', said: 'stop the upgrade under way'},
            ],
        },
    ],
    doors: [],
};

module.exports = packages_manifest;
