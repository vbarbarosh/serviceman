import format_bytes from './format_bytes.js';

// How many of the paths left on a machine a note names, the rest counted
const PATHS_SHOWN = 3;
// The reason of a move a person ended, as serviceman writes it (service_move)
const STOPPED = 'it was stopped by hand';

// What the notes under a service's head say of its moves to other machines: the one it is on, how
// the last one ended, and what one left on a machine it does not run on. [] for nothing.
//
//     view      the service as the status has it, `move` as service_move_view makes it
//     remotes   the machines' views, as the status has them
//
//     [{kind: 'left', machine: 'laptop', can_delete: true, tone: 'acc', icon: 'moved',
//       title: 'It runs on vps1 now',
//       text: 'What it had on laptop is still there, 126MB, and nothing uses it.',
//       paths: ['/srv/notes'], paths_more: 0, lines: []}]
//
// kind is going, back (on its way back), failed, moved (there, with nothing left behind) or left;
// machine the one something is left on, '' for the other kinds; icon a kind's, its own but where
// what was left is the news that it moved; tone as service_note_said has it.
function service_move_said(view, remotes)
{
    const {going, ended, left} = view.move;
    if (going !== null) {
        return [going_note(going)];
    }
    const out = [];
    if ((ended !== null) && (ended.ok === false)) {
        out.push(failed_note(view.name, ended));
    }
    const runs = (ended === null) ? '' : `It ${(view.phase === 'running') ? 'runs' : 'is'} on ${ended.to} now`;
    if ((ended !== null) && ended.ok && (left.length === 0)) {
        out.push(note_make({kind: 'moved', tone: 'acc', title: runs, text: `Nothing of it is left on ${ended.from}.`}));
    }
    for (const item of left) {
        const from_there = (ended !== null) && ended.ok && (ended.from === item.machine);
        out.push(left_note(item, from_there ? runs : '', remotes));
    }
    return out;
}

function going_note(going)
{
    const {from, to, step} = going;

    // What it waits for, a machine that is away or a try a few seconds from now, in serviceman's words
    const waits = (going.said === '') ? '' : ` Just now: ${going.said}. It goes on by itself.`;
    if (step === 'back') {
        return note_make({kind: 'back', tone: 'busy', title: `On its way back to ${from}`, text: `Its move to ${to} is given up: ${going.reason}. What was copied is taken away there.${waits}`});
    }
    const text = {
        images: `${to} fetches the image first; on ${from} it stays as it is meanwhile.`,
        stopping: `It is stopped on ${from}, so that its files stand still while they go.`,
        copying: `Its files go to ${to}. It is stopped meanwhile, and a visitor waits for it.`,
        setting: `Its files are there. It is set up on ${to} now.`,
        starting: `Its files are there. It has moved once it answers on ${to}.`,
    }[step];
    return note_make({kind: 'going', tone: 'acc', title: `Moving to ${to}`, text: `${text}${waits}`});
}

function failed_note(name, ended)
{
    const {from, to} = ended;
    const lines = ended.lines || [];

    // A reason may open with the service's name, for the log: here it stands right under that name
    const reason = ended.reason.replace(`${name}: `, '');
    const kept = `It is on ${from}, as it was.`;
    if (reason === STOPPED) {
        return note_make({kind: 'failed', tone: 'idle', title: `Its move to ${to} was stopped`, text: kept});
    }
    return note_make({kind: 'failed', tone: 'bad', title: `It did not move to ${to}`, text: `${capital(reason)}. ${kept}${(lines.length > 0) ? ' The last it said there:' : ''}`, lines});
}

//     runs   'It runs on vps1 now' where the move that left this is the news, '' where it is old
function left_note(item, runs, remotes)
{
    const {machine, paths} = item;
    const online = remotes.some(v => (v.name === machine) && (v.phase === 'online'));
    const size = (item.bytes > 0) ? `, ${format_bytes(item.bytes)}` : '';
    const what = (item.error === '') ? `What it had on ${machine}` : `What was copied to ${machine}`;
    const why = (item.error === '') ? '' : ` It could not be deleted then: ${item.error}.`;
    const wait = online ? '' : ` ${machine} is offline: it can be deleted once it is back.`;
    const text = (runs === '') ? `Nothing uses it${size}.` : `${what} is still there${size}, and nothing uses it.`;
    return note_make({
        kind: 'left',
        machine,
        can_delete: online,
        tone: (runs === '') ? 'idle' : 'acc',
        icon: (runs === '') ? 'left' : 'moved',
        title: (runs === '') ? `${what} is still there` : runs,
        text: `${text}${why}${wait}`,
        paths: paths.slice(0, PATHS_SHOWN),
        paths_more: Math.max(0, paths.length - PATHS_SHOWN),
    });
}

function note_make(note)
{
    return Object.assign({icon: note.kind, machine: '', can_delete: false, paths: [], paths_more: 0, lines: []}, note);
}

function capital(text)
{
    return text.slice(0, 1).toUpperCase() + text.slice(1);
}

export default service_move_said;
