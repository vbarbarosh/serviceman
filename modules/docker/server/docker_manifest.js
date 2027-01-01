// What the Docker module holds and does, for its host to route, check and show: the containers,
// the compose projects they came from, the images, volumes and networks, and what is done to
// each. A long command answers a stream of its lines, or the lines themselves where the host
// keeps no streams (answer: stream). Their columns are how a page draws them (items_view), the
// first to fold the lowest; a container stands with its compose project, and its status folds
// before the size the page puts beside it, its dot saying the same.
const docker_manifest = {
    module: 'docker',
    title: 'Docker',
    kinds: [
        {
            kind: 'containers',
            said: 'a container: its name, image, state, ports and compose project',
            id: '[0-9a-f]{12,64}',
            example: '3f2a9c1b7d4e',
            read: {right: {right: 'containers', said: 'read the containers'}},
            key: 'id',
            find: 'a container',
            search: ['name', 'service', 'image', 'project'],
            group: 'project',
            columns: [
                {key: 'name', label: 'Container', wraps: true},
                {key: 'image', label: 'Image', room: 24, fold: 2, muted: true},
                {key: 'ports', label: 'Ports', room: 24, fold: 1, muted: true},
                {key: 'status', label: 'Status', room: 22, fold: 3},
            ],
            commands: [
                {command: 'start', on: 'item', said: 'start it'},
                {command: 'stop', on: 'item', said: 'stop it'},
                {command: 'restart', on: 'item', said: 'restart it'},
                {command: 'remove', on: 'item', said: 'remove it, once stopped', danger: true},
            ],
        },
        {
            kind: 'projects',
            said: 'a compose project, by name, as its containers\' labels say; listed with them',
            id: '[^/]+',
            example: 'web',
            commands: [
                {command: 'update', on: 'item', said: 'pull its images, make again what changed', answer: 'stream'},
                {command: 'recreate', on: 'item', said: 'pull its images, take it down, bring it up', answer: 'stream'},
                {command: 'free', on: 'item', said: 'take it down, remove its old images no container runs, bring it up from the images it runs', answer: 'stream', danger: true},
            ],
        },
        {
            kind: 'images',
            said: 'an image: its tags, size, and the containers made from it',
            id: 'sha256:[0-9a-f]{64}|[0-9a-f]{12,64}',
            example: 'sha256:5d0da3dc976460b72c77d94c8a1ad043720b0416bfc16c52c45d4847e53fadb6',
            read: {},
            key: 'id',
            find: 'an image',
            search: ['tags', 'id', 'used_by'],
            columns: [
                {key: 'tags', label: 'Image', wraps: true},
                {key: 'id', label: 'Id', room: 14, fold: 1, muted: true},
                {key: 'size', label: 'Size', room: 9, as: 'bytes', fold: 4, sort: true},
                {key: 'created_ms', label: 'Created', room: 10, as: 'ago', fold: 3, muted: true, sort: true},
                {key: 'used_by', label: 'Used by', room: 26, fold: 2},
            ],
            commands: [
                {command: 'pull', on: 'item', said: 'pull it again under its first tag', answer: 'stream'},
                {command: 'remove', on: 'item', said: 'remove it', danger: true},
                {command: 'prune', on: 'kind', said: 'remove the dangling ones, or with all=1 every one no container uses', query: ['all'], answer: 'stream', danger: true},
            ],
        },
        {
            kind: 'volumes',
            said: 'a volume: its name, size, and the containers that mount it',
            id: '[^/]+',
            example: 'web_data',
            read: {},
            key: 'name',
            find: 'a volume',
            search: ['name', 'project', 'used_by'],
            columns: [
                {key: 'name', label: 'Volume', wraps: true, sort: true},
                {key: 'project', label: 'Project', room: 14, fold: 3, muted: true, sort: true},
                {key: 'driver', label: 'Driver', room: 10, fold: 1, muted: true},
                {key: 'created_ms', label: 'Created', room: 10, as: 'ago', fold: 2, muted: true, sort: true},
                {key: 'used_by', label: 'Mounted by', room: 26, fold: 4},
            ],
            commands: [
                {command: 'open', on: 'item', said: 'mount it in a helper, for its files to be read'},
                {command: 'close', on: 'item', said: 'let the helper go'},
                {command: 'remove', on: 'item', said: 'remove it and what is in it', danger: true},
                {command: 'prune', on: 'kind', said: 'remove every one no container mounts', answer: 'stream', danger: true},
            ],
        },
        {
            kind: 'networks',
            said: 'a network: its name, driver, and the containers on it',
            id: '[0-9a-f]{12,64}',
            example: '7b1d2e3f4a5c',
            read: {},
            key: 'id',
            find: 'a network',
            search: ['name', 'project', 'subnet', 'used_by'],
            columns: [
                {key: 'name', label: 'Network', wraps: true, sort: true},
                {key: 'project', label: 'Project', room: 14, fold: 3, muted: true, sort: true},
                {key: 'driver', label: 'Driver', room: 10, fold: 1, muted: true},
                {key: 'subnet', label: 'Subnet', room: 18, fold: 2, muted: true},
                {key: 'used_by', label: 'Containers', room: 26, fold: 4},
            ],
            commands: [
                {command: 'remove', on: 'item', said: 'remove it', danger: true},
                {command: 'prune', on: 'kind', said: 'remove every one no container is on, the built-in ones aside', answer: 'stream', danger: true},
            ],
        },
    ],
    doors: [
        {door: 'containers/<id>/fs', re: '^/containers/[0-9a-f]{12,64}/fs(/.*)?$', methods: ['GET', 'POST'], said: 'a container\'s files, through the File Manager\'s API'},
        {door: 'disk', re: '^/disk$', methods: ['GET'], said: 'what docker holds on the disk, for each compose project and in all: its images, what its containers wrote, its volumes, logs and folder'},
    ],
};

module.exports = docker_manifest;
