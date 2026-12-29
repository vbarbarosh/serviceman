// What the File Manager's copies hold and do, for their host to route, check and show: one
// kind, the copies between disks, asked about, made, answered, given up, paused and resumed, and the
// list cleared of what is over
const file_manager_transfers_manifest = {
    module: 'file_manager',
    title: 'Copies',
    kinds: [
        {
            kind: '',
            said: 'a copy from one disk to another: from, to, how far, its state',
            id: '[0-9a-f]+',
            example: '9c1b7d4e',
            read: {},
            commands: [
                {command: 'create', on: 'kind', said: 'copy a file or a folder into a folder of a disk; there: keep leaves the files that are there already', body: ['from', 'to', 'there']},
                {command: 'there', on: 'kind', said: 'which files of names of a folder are there already, where a copy would put them', body: ['from', 'to']},
                {command: 'cancel', on: 'item', said: 'give it up'},
                {command: 'fit', on: 'item', said: 'one that asks, since it does not fit there: bring what does, of it and of all asked for with it'},
                {command: 'clear', on: 'kind', said: 'take what is over off the list'},
                {command: 'pause', on: 'kind', said: 'stop the copy under way where it is, and start no other'},
                {command: 'resume', on: 'kind', said: 'carry on the copies paused'},
            ],
        },
    ],
    doors: [],
};

module.exports = file_manager_transfers_manifest;
