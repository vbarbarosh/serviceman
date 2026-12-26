const EventEmitter = require('events');
const addon_serialize = require('@xterm/addon-serialize');
const log_bind = require('./log_bind');
const log_event = require('./log_event');
const string_decoder = require('string_decoder');
const terminal_cast_begin = require('./terminal_cast_begin');
const terminal_lines_watch = require('./terminal_lines_watch');
const terminal_screen_drawn = require('./terminal_screen_drawn');
const token_line_add = require('./token_line_add');
const token_terminals_of = require('./token_terminals_of');
const token_use_add = require('./token_use_add');
const xterm_headless = require('@xterm/headless');

// The lines kept above the screen here: a line entered is read back from where it began
const SCROLLBACK = 1000;
// The size of a terminal nobody gave one
const SIZE_NONE = {cols: 80, rows: 24};
// What waits to be written and drawn here before the terminal is held back: a burst of output,
// `cat` of a long file, passes as fast as it did unrecorded
const HOLD_BYTES = 32*1024*1024;

// A terminal joined with a token, recorded as it passes through here, whole (terminal_cast_begin),
// and each line entered in it told (terminal_lines_watch, token_line_add): whoever is in the
// terminal is not where its record is. A record that cannot be written costs the record, never
// the terminal: the use says so, and the log.
//
//     stream    the terminal's, from its machine
//     about     {token, use, remote, term, size}: the token and its use the terminal was joined
//               with, the names of the machine and of the terminal, and its size: {cols, rows}, a
//               promise of it, or null for not known
//
// Answers {stream, sized, stop}: `stream` is what the pane is joined to in the terminal's place
// (terminal_attach). Once the pane goes, the terminal is read on here until it has shown what was
// typed last, a minute at most: whoever types and leaves at once is in the record too. sized(size)
// says the terminal has another size now, whoever gave it; stop() ends the record with what came
// so far, and resolves when all of it is on the disk.
function terminal_record_begin(app, stream, about)
{
    let is_busy = false;

    // The pane went; the terminal itself is over; the record is ended
    let is_left = false;
    let is_over = false;
    let is_ended = false;
    let ended_say = null;

    // Held back by the pane, and by what waits here
    let is_paused = false;
    let is_held = false;
    let waiting_bytes = 0;

    const time0 = Date.now();
    const ended = new Promise(v => (ended_say = v));
    const records = token_terminals_of(app).records;
    const queue = [];
    const decoder = new string_decoder.StringDecoder('utf8');
    const terminal = new xterm_headless.Terminal(Object.assign({scrollback: SCROLLBACK, allowProposedApi: true}, SIZE_NONE));
    const serialize = new addon_serialize.SerializeAddon();
    terminal.loadAddon(serialize);
    const lines = terminal_lines_watch(terminal, log_bind(line_found));
    const cast = terminal_cast_begin(app, {token_id: about.token.id, use_id: about.use.id, title: `${about.term} on ${about.remote}, joined with ${about.token.label}`, failed: log_bind(record_failed)});
    const pane = pane_make();
    const out = {remote: about.remote, term: about.term, stream: pane, sized, stop};
    records.add(out);
    about.use.recorded = new Date(time0).toISOString();
    push({kind: 'begin', at: time0});
    stream.on('data', function (chunk) {
        push({kind: 'shown', at: Date.now(), chunk});
        if (is_left === false) {
            pane.emit('data', chunk);
        }
    });
    stream.on('error', function (error) {
        if (is_left === false) {
            pane.emit('error', error);
        }
    });
    stream.on('close', function () {
        over();
        pane.emit('close');
    });
    return out;

    // What terminal_attach joins the pane to: the terminal, listened to on its way
    function pane_make() {
        const out = new EventEmitter();
        out.write = function (text) {
            push({kind: 'typed', at: Date.now(), text});
            stream.write(text);
        };
        out.pause = function () {
            is_paused = true;
            flow_set();
        };
        out.resume = function () {
            is_paused = false;
            flow_set();
        };
        out.destroy = function () {
            if (is_left) {
                return;
            }
            is_left = true;
            is_paused = false;
            flow_set();
            push({kind: 'left', at: Date.now()});
        };
        return out;
    }

    function flow_set() {
        if (is_paused || is_held) {
            stream.pause();
        }
        else {
            stream.resume();
        }
    }

    function sized(size) {
        push({kind: 'sized', at: Date.now(), size});
    }

    // One thing after another, in the order they came: a key typed after some output finds the
    // screen with that output drawn
    async function push(item) {
        queue.push(item);
        waiting_bytes += bytes_of(item);
        if (waiting_bytes > HOLD_BYTES) {
            is_held = true;
            flow_set();
        }
        if (is_busy) {
            return;
        }
        is_busy = true;
        while (queue.length > 0) {
            const taken = queue.shift();
            await item_take(taken);
            waiting_bytes -= bytes_of(taken);
            if (is_held && (waiting_bytes < HOLD_BYTES/2)) {
                is_held = false;
                flow_set();
            }
        }
        is_busy = false;
        await end();
    }

    async function item_take(item) {
        if (item.kind === 'begin') {
            const size = await about.size;
            size_set((size === null) ? SIZE_NONE : size);
            await cast.part_begin(item.at, {cols: terminal.cols, rows: terminal.rows}, '');
        }
        else if (item.kind === 'shown') {
            await text_take(item.at, decoder.write(item.chunk));
        }
        else if (item.kind === 'typed') {
            lines.typed(item.text, item.at);
        }
        else if ((item.kind === 'sized') && size_set(item.size)) {
            await cast.write(item.at, 'r', `${terminal.cols}x${terminal.rows}`);
        }
        else if (item.kind === 'left') {
            lines.left();
        }
    }

    // Whether it is another size
    function size_set(size) {
        if ((size.cols === terminal.cols) && (size.rows === terminal.rows)) {
            return false;
        }
        terminal.resize(size.cols, size.rows);
        return true;
    }

    async function text_take(at, text) {
        if (cast.is_due(at) === false) {
            await text_draw(at, text);
            return;
        }
        const cut = cut_of(text);
        if (cut === -1) {
            await text_draw(at, text);
            return;
        }
        await text_draw(at, text.slice(0, cut));
        await cast.part_begin(at, {cols: terminal.cols, rows: terminal.rows}, await terminal_screen_drawn(terminal, serialize));
        await text_draw(at, text.slice(cut));
    }

    async function text_draw(at, text) {
        if (text === '') {
            return;
        }
        await cast.write(at, 'o', text);
        await new Promise(v => terminal.write(text, v));
        lines.drawn();
    }

    function line_found(line) {
        token_line_add(app, about, line);
        end();
    }

    function stop() {
        stream.destroy();
        over();
        return ended;
    }

    function over() {
        is_over = true;
        push({kind: 'over', at: Date.now()});
    }

    // Once the terminal is over, or nobody types in it and nothing typed is waited for; not
    // before everything that came is taken
    async function end() {
        if (is_ended || is_busy || ((is_over === false) && ((is_left === false) || lines.is_waiting()))) {
            return;
        }
        is_ended = true;
        records.delete(out);
        stream.destroy();
        lines.close();
        await cast.end();
        terminal.dispose();
        ended_say();
    }

    // The line of a use that is over already is written again, with what is known of it now
    function record_failed(reason) {
        log_event(app, 'terminal_record_error', {token: about.token.id, use: about.use.id, reason});
        about.use.not_recorded = reason;
        if (is_left) {
            token_use_add(app, about.token.id, about.use);
        }
    }
}

function bytes_of(item)
{
    return (item.chunk === undefined) ? 0 : item.chunk.length;
}

// Where in what is shown a part of a recording may end and the next one begin: before an escape
// sequence, or after a line. In the middle of a sequence, the rest of it would be text on the new
// part's screen; so -1 for nowhere in this piece.
function cut_of(text)
{
    const escape = text.indexOf('\x1b');
    const line = Math.max(text.lastIndexOf('\n'), text.lastIndexOf('\r'));
    return (escape !== -1) ? escape : (line === -1) ? -1 : line + 1;
}

module.exports = terminal_record_begin;
