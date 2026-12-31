// What the Terminal module holds and does, for its host to route, check and show: one kind, the
// kept terminals of the machine, made, signalled, ended and joined. Joining one answers a
// stream that goes both ways, opened as a WebSocket where the answer says. `fenced` is the right
// that opens the same doors to the terminals of the caller's own fence alone: which those are is
// the host's to say.
const RIGHT = {right: 'terminals', said: 'use the terminals', fenced: 'terminals_fenced'};

const terminal_manifest = {
    module: 'terminal',
    title: 'Terminal',
    kinds: [
        {
            kind: '',
            said: 'a kept terminal: its name, when it was made, how many have joined it, its folder',
            id: '[A-Za-z0-9_-]{1,64}',
            example: 'work',
            read: {right: RIGHT},
            commands: [
                {command: 'create', on: 'kind', said: 'make one, named or the next free number', body: ['name', 'cols', 'rows', 'env', 'cwd'], right: RIGHT},
                {command: 'signal', on: 'item', said: 'send a signal to its shell, or to what runs in front', body: ['signal', 'to'], right: RIGHT},
                {command: 'end', on: 'item', said: 'hang up its shell, the terminal gone; with idle, only while nothing would end with it', body: ['idle'], danger: true, right: RIGHT},
                {command: 'join', on: 'item', said: 'join it, made if it is not running: a stream both ways, for a WebSocket', answer: 'stream', right: RIGHT},
            ],
        },
    ],
    doors: [],
};

module.exports = terminal_manifest;
