// What the Disks module holds and does, for its host to route, check and show: one kind, the
// mounted file systems of the remote, read and nothing else, and one door that counts what
// takes the space in a folder. Its columns are how a page draws them (items_view): Disk and
// Space used never folded, Inodes free first and Free last.
const disks_manifest = {
    module: 'disks',
    title: 'Disks',
    kinds: [
        {
            kind: '',
            said: 'a disk: its device, type, where it is mounted, its size, use and inodes',
            id: '.+',
            example: '/dev/sda1',
            read: {right: {right: 'disks', said: 'read the disks'}},
            key: ['device', 'mounts'],
            find: 'a disk',
            search: ['device', 'mounts', 'type'],
            columns: [
                {key: 'device', label: 'Disk', as: 'code', wraps: true},
                {key: 'mounts', label: 'Mounted at', room: 24, fold: 4},
                {key: 'type', label: 'Type', room: 14, fold: 3},
                {key: 'used', label: 'Space used', room: 22, as: 'share', of: 'total', levels: [0.75, 0.9], sort: true},
                {key: 'free', label: 'Free', room: 9, as: 'bytes', fold: 5, sort: true},
                {key: 'inodes_used', label: 'Inodes used', room: 18, as: 'share', of: 'inodes_total', unit: 'count', levels: [0.75, 0.9], none: 'not counted', fold: 2},
                {key: 'inodes_free', label: 'Inodes free', room: 12, as: 'count', none: 'not counted', fold: 1},
            ],
            commands: [],
        },
    ],
    // What takes the space in one folder: the names and sizes of the folders in it, never what
    // is in a file; and how such a count goes while it runs
    doors: [
        {door: 'usage', re: '^/usage$', methods: ['GET'], said: 'what takes the space in one folder: its folders, biggest first', right: {right: 'disks', said: 'read the disks'}},
        {door: 'usage_progress', re: '^/usage/progress$', methods: ['GET'], said: 'how a count of a folder goes: the folders counted so far', right: {right: 'disks', said: 'read the disks'}},
    ],
};

module.exports = disks_manifest;
