// What of an entry may name a folder of its remote
const FIELDS = ['cwd', 'command', 'argv', 'env', 'lifecycle', 'volumes', 'folders', 'args', 'run_args'];

// The config as it is once a service runs on another remote, changed in place: its entry names that
// remote alone, and each of its lines that names a folder which goes to another path there names
// that one; the forwards that are part of it come from there. One of these that would show up where
// the program itself listens now is let go: its port is there without it. A picked database that
// stays behind is brought to the program by a forward of its own.
//
//     move = {from, to, paths: [[before, after]], forwards: [forward]}
//     ->     {dropped: [label], added: [label]}
function service_move_entry(json, name, move)
{
    const entry = json.services.find(v => v.name === name);
    if (entry.remotes === undefined) {
        entry.remote = move.to;
    }
    else {
        entry.remotes = [move.to];
        delete entry.remote;
    }
    for (const field of FIELDS.filter(v => entry[v] !== undefined)) {
        entry[field] = service_move_entry.paths_put(entry[field], move.paths);
    }
    const forwards = Array.isArray(json.forwards) ? json.forwards : [];
    for (const item of forwards.filter(v => is_tied(v, name) && (v.from.remote === move.from))) {
        item.from = Object.assign({}, item.from, {remote: move.to});
    }
    const dropped = forwards.filter(v => is_tied(v, name) && is_looped(v));
    const kept = forwards.filter(v => (dropped.includes(v) === false)).concat(move.forwards);
    if (kept.length === 0) {
        delete json.forwards;
    }
    else {
        json.forwards = kept;
    }
    return {dropped: dropped.map(v => v.label), added: move.forwards.map(v => v.label)};
}

service_move_entry.FIELDS = FIELDS;

// A value of an entry with every path of `paths` in it, whole or with something under it, at its new
// place: /home/user/notes and /home/user/notes/data, never /home/user/notes-old
service_move_entry.paths_put = function (value, paths) {
    if ((typeof value === 'string') && (paths.length > 0)) {
        // All of them at once, the longest first: one put in is not taken for another
        const sorted = paths.slice().sort((a, b) => b[0].length - a[0].length);
        const re = new RegExp(`(^|[\\s"'=:,;(])(${sorted.map(v => v[0].replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})(?=$|[\\s"':,;)/])`, 'g');
        return value.replace(re, (found, lead, before) => `${lead}${sorted.find(v => v[0] === before)[1]}`);
    }
    if (Array.isArray(value)) {
        return value.map(v => service_move_entry.paths_put(v, paths));
    }
    if ((value !== null) && (typeof value === 'object')) {
        return Object.fromEntries(Object.entries(value).map(v => [v[0], service_move_entry.paths_put(v[1], paths)]));
    }
    return value;
};

function is_tied(forward, name)
{
    return (forward !== null) && (typeof forward === 'object') && (forward.service === name) && (forward.from !== null) && (typeof forward.from === 'object');
}

// Both its ends on one remote and one port or socket: what connects there reaches the program
function is_looped(forward)
{
    const [from, to] = [forward.from, forward.to];
    if ((to === null) || (typeof to !== 'object') || (to.remote !== from.remote)) {
        return false;
    }
    return (from.port === undefined) ? (from.socket === to.socket) : (from.port === to.port);
}

module.exports = service_move_entry;
