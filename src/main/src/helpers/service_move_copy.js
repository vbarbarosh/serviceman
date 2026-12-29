const copy_straight_of = require('./copy_straight_of');
const log_event = require('./log_event');
const path = require('path');
const remote_call = require('./remote_call');
const remote_disk = require('./remote_disk');
const service_copy_start = require('./service_copy_start');
const service_move_taken = require('./service_move_taken');
const service_moves = require('./service_moves');
const timers = require('timers/promises');
const transfer_queue = require('../../../../modules/file_manager/server/transfer_queue');
const transfer_store = require('../../../../modules/file_manager/server/transfer_store');

// How often how far a copy is goes to the page
const LOOK_MS = 250;

// The queues of the moves under way, by service
const queues = new Map();

// Everything of a move that goes, copied one thing after the other, the service stopped: its folder
// with the modes it has, and what containers write with its owners as well (service_move_things).
// By a queue of the move's own: a copy a person asked for before is not waited for. It keeps how far
// it is beside the move, so a restart of serviceman goes on from there, as any copy does.
//
// A machine that goes away is waited for, and what came of a thing is carried on; whatever else goes
// wrong ends the move, with the machine's own words.
async function service_move_copy(app, move, service)
{
    const queue = queue_of(app, move);
    const going = move.things.filter(v => v.bring);
    const copy_stop = service_copy_start(service, {title: `${move.service} to ${move.to}`, unit: 'file', files: null, files_done: 0, bytes: going.every(v => v.bytes !== null) ? move.bytes : null, bytes_done: 0, ratio: null, now: null});
    const copy = service.state.copy;
    try {
        for (const thing of going) {
            const item = (thing.copy === undefined) ? undefined : queue.items.find(v => v.id === thing.copy);
            if ((thing.done !== true) && (item === undefined)) {
                if ((thing.copy === undefined) && (await service_move_taken(app, app.remote_by_name[move.to], thing))) {
                    throw new Error(`something came to stand at ${thing.to} on ${move.to} since the move began`);
                }
                await place_make(app, move, thing);
                thing.copy = thing_add(queue, move, thing).id;
                service_moves.write(app);
            }
            if (thing.done !== true) {
                await thing_wait(move, copy, queue.items.find(v => v.id === thing.copy), (going.length === 1));
                thing.done = true;
                service_moves.write(app);
            }
            copy.bytes_done += (thing.bytes === null) ? 0 : thing.bytes;
        }
    }
    finally {
        copy_stop();
        queues.delete(move.service);
    }
}

// The copy under way ends at once: whatever came of it is taken away with the rest of the move
service_move_copy.stop = function (app, name) {
    const queue = queues.get(name);
    for (const item of (queue === undefined) ? [] : queue.items) {
        queue.cancel(item.id);
    }
};

function queue_of(app, move)
{
    function log(event, fields) {
        log_event(app, event, fields);
    }

    const out = transfer_queue({
        store: transfer_store(service_moves.dir_of(app, move.service), log),
        disk_of: function (name, within, exact) {
            const remote = app.remote_by_name[name];
            if ((remote === undefined) || (remote.state.phase !== 'online')) {
                return null;
            }
            return remote_disk(app, remote, {root: (within === undefined) ? undefined : [within], exact});
        },
        straight_of: function (from, to) {
            return copy_straight_of(app, from, to);
        },
        log,
    });
    queues.set(move.service, out);
    return out;
}

// The folder a box writes into has to be there before it: made as the agent's own user where that
// one may, else as root. The queue makes a folder of files itself.
async function place_make(app, move, thing)
{
    if ((thing.way !== 'box') || (thing.kind === 'volume')) {
        return;
    }
    const remote = app.remote_by_name[move.to];
    try {
        await remote_call(app, remote, 'dir_create', {path: thing.to});
    }
    catch (error) {
        if (/EACCES|EPERM/.test(error.message) === false) {
            throw error;
        }
        await remote_call(app, remote, 'box', {action: 'make', source: thing.to});
    }
}

function thing_add(queue, move, thing)
{
    if (thing.way === 'box') {
        const source = (thing.kind === 'volume') ? thing.volume : thing.path;
        return queue.add({disk: move.from, path: source, box: true}, {disk: move.to, dir: thing.to, box: {labels: thing.labels}});
    }
    return queue.add({disk: move.from, path: thing.path}, {disk: move.to, dir: path.posix.dirname(thing.to), name: path.posix.basename(thing.to)}, false, {exact: true, without: thing.without});
}

// How many files there are is known of a folder once it is walked, and of a volume never: said of a
// thing that goes alone, and of several together not at all
async function thing_wait(move, copy, item, is_alone)
{
    const [bytes, files] = [copy.bytes_done, copy.files_done];
    while (['ok', 'error', 'cancelled'].includes(item.phase) === false) {
        copy.bytes_done = bytes + item.received;
        copy.files_done = files + item.files_done;
        copy.files = is_alone ? item.files : null;
        copy.now = item.now;
        move.said = (item.phase === 'retrying') ? `${item.said}; tried again in ${item.wait_s} s` : '';
        await timers.setTimeout(LOOK_MS);
    }
    copy.bytes_done = bytes;
    copy.files_done = files + item.files_done;
    move.said = '';
    if (item.phase !== 'ok') {
        throw new Error((item.phase === 'cancelled') ? 'the copy was stopped' : item.said);
    }
}

module.exports = service_move_copy;
