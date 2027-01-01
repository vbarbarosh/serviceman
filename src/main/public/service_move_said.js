import format_bytes from './format_bytes.js';
import format_ms from './format_ms.js';

// How many of the paths left on a machine a note names, the rest counted
const PATHS_SHOWN = 3;
// The lines a setup or a start there printed that a note shows, the newest
const LINES_SHOWN = 3;
// The reason of a move a person ended, as serviceman writes it (service_move)
const STOPPED = 'it was stopped by hand';

// What the notes under a service's head say of its moves to other machines: the one it is on, how
// the last one ended, and what one left on a machine it does not run on. [] for nothing.
//
//     view      the service as the status has it, `move` as service_move_view makes it
//     remotes   the machines' views, as the status has them
//
//     [{kind: 'going', tone: 'acc', icon: 'going', title: 'Moving to vps1',
//       steps: [{text: 'Pull image', state: 'done', said: '', waits: '', copy: null, lines: []},
//               {text: 'Stop on laptop', state: 'now', said: '4s', waits: '', copy: null, lines: []},
//               {text: 'Copy files', state: 'next', said: '', waits: '', copy: null, lines: []}]},
//      {kind: 'left', machine: 'laptop', can_delete: true, tone: 'acc', icon: 'moved',
//       title: 'Moved to vps1', texts: ['Old files on laptop: 126MB'],
//       paths: ['/srv/notes'], paths_more: 0}]
//
// kind is going, back (on its way back), failed, moved (there, with nothing left behind) or left;
// machine the one something is left on, '' for the other kinds; icon a kind's, its own but where
// what was left is the news that it moved; tone as service_note_said has it. Of a step, said is how
// long it has taken, waits what it waits for, copy what is on its way there, as the page draws every
// copy, and lines what it printed there.
function service_move_said(view, remotes)
{
    const {going, ended, left} = view.move;
    if (going !== null) {
        return [(going.step === 'back') ? back_note(going) : going_note(view)];
    }
    const out = [];
    if ((ended !== null) && (ended.ok === false)) {
        out.push(failed_note(view.name, ended));
    }
    const moved = (ended === null) ? '' : `Moved to ${ended.to}`;
    if ((ended !== null) && ended.ok && (left.length === 0)) {
        out.push(note_make({kind: 'moved', tone: 'acc', title: moved}));
    }
    for (const item of left) {
        const from_there = (ended !== null) && ended.ok && (ended.from === item.machine);
        out.push(left_note(item, from_there ? moved : '', remotes));
    }
    return out;
}

// Each step with its state, and the one under way with how long it has taken, what it waits for, how
// far its copy is and what it prints
function going_note(view)
{
    const {going} = view.move;
    const {from, to, step, steps} = going;
    const copy = copy_known(view.copy);
    const texts = {
        images: 'Pull image',
        stopping: `Stop on ${from}`,
        copying: 'Copy files',
        setting: `Set up on ${to}`,
        starting: `Start on ${to}`,
    };
    const unpacks = (copy !== null) && (copy.unit === 'layer') && (copy.ratio === 1);
    const shown = {
        said: said_join([unpacks ? 'unpacking' : '', took_said(going)]),
        waits: reason_said(going.said, going),
        copy,
        lines: ['setting', 'starting'].includes(step) ? view.said.slice(-LINES_SHOWN) : [],
    };
    const now = steps.indexOf(step);
    return note_make({kind: 'going', tone: 'acc', title: `Moving to ${to}`, steps: steps.map((v, i) => step_make(texts[v], i - now, shown))});
}

//     after   how many steps after the one under way it comes: below 0 it is done
//     shown   what the one under way shows: said, waits, copy and lines
function step_make(text, after, shown)
{
    if (after === 0) {
        return Object.assign({text, state: 'now'}, shown);
    }
    return {text, state: (after < 0) ? 'done' : 'next', said: '', waits: '', copy: null, lines: []};
}

function back_note(going)
{
    const reason = (going.reason === STOPPED) ? '' : reason_said(going.reason, going);
    return note_make({kind: 'back', tone: 'busy', title: said_join([`Rolling back to ${going.from}`, took_said(going)]), texts: [reason, reason_said(going.said, going)]});
}

// What is on its way, or null. Of an image nothing is known until its first layer is named, and that an
// older agent under podman never does.
function copy_known(copy)
{
    if ((copy === null) || (copy === undefined)) {
        return null;
    }
    return ((copy.unit === 'layer') && (copy.files === null)) ? null : copy;
}

function took_said(going)
{
    return (going.step_ms === null) ? '' : format_ms(going.step_ms);
}

function said_join(parts)
{
    return parts.filter(v => (v !== '')).join(', ');
}

function failed_note(name, ended)
{
    const {from, to} = ended;
    const lines = ended.lines || [];

    // A reason may open with the service's name, for the log: here it stands right under that name
    const reason = ended.reason.replace(`${name}: `, '');
    if (reason === STOPPED) {
        return note_make({kind: 'failed', tone: 'idle', title: `Move to ${to} cancelled`, texts: [`Still on ${from}`]});
    }
    return note_make({kind: 'failed', tone: 'bad', title: `Move to ${to} failed`, texts: [reason_said(reason, ended), `Still on ${from}`], lines});
}

//     moved   'Moved to vps1' where the move that left this is the news, '' where it is old
function left_note(item, moved, remotes)
{
    const {machine, paths} = item;
    const online = remotes.some(v => (v.name === machine) && (v.phase === 'online'));
    const what = `${(item.error === '') ? 'Old files' : 'Copied files'} on ${machine}`;
    const size = (item.bytes > 0) ? format_bytes(item.bytes) : '';
    const why = [(item.error === '') ? '' : `Delete failed: ${item.error}`, online ? '' : `${machine} is offline`];
    return note_make({
        kind: 'left',
        machine,
        can_delete: online,
        tone: (moved === '') ? 'idle' : 'acc',
        icon: (moved === '') ? 'left' : 'moved',
        title: (moved === '') ? what : moved,
        texts: [(moved === '') ? size : what + ((size === '') ? '' : `: ${size}`)].concat(why),
        paths: paths.slice(0, PATHS_SHOWN),
        paths_more: Math.max(0, paths.length - PATHS_SHOWN),
    });
}

function note_make({texts = [], ...note})
{
    return Object.assign({icon: note.kind, machine: '', can_delete: false, steps: [], paths: [], paths_more: 0, lines: []}, note, {texts: texts.filter(v => (v !== ''))});
}

// A reason as a line of its own; one that begins with the name of a machine keeps it as it is
function reason_said(reason, {from, to})
{
    const is_name = [from, to].some(v => reason.startsWith(`${v} `));
    return is_name ? reason : reason.slice(0, 1).toUpperCase() + reason.slice(1);
}

export default service_move_said;
