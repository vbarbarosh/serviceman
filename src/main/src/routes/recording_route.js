const route_param = require('../helpers/route_param');
const send_json = require('../helpers/send_json');
const state_place_said = require('../helpers/state_place_said');
const stream = require('stream');
const terminal_cast_lines = require('../helpers/terminal_cast_lines');
const token_recording_read = require('../helpers/token_recording_read');
const token_terminals_dir = require('../helpers/token_terminals_dir');
const token_terminals_read = require('../helpers/token_terminals_read');
const token_use_id = require('../helpers/token_use_id');
const token_use_ms = require('../helpers/token_use_ms');
const token_use_read = require('../helpers/token_use_read');

const RE_RECORDING = /^\/api\/v1\/tokens\/([0-9a-f]+)\/uses\/([^/]+)\/recording(\.cast|\/[^/]+)?$/;

// GET /api/v1/tokens/<id>/uses/<use>/recording          what there is of the recording of the
//                                                       terminal this use joined
//                                                       (token_recording_read), whether it goes
//                                                       on, `open`, `dir`, where it is, and
//                                                       `not_recorded`, why some of it or all of
//                                                       it could not be written, or null
// GET /api/v1/tokens/<id>/uses/<use>/recording/<part>   one part of it, unpacked: asciicast v2
// GET /api/v1/tokens/<id>/uses/<use>/recording.cast     all of it as one asciicast, to keep
//
// True when the request was one of these. The owner's alone, checked before this: no token reads
// a recording, its own neither.
async function recording_route(app, req, res, url)
{
    const found = RE_RECORDING.exec(url.pathname);
    if ((found === null) || (req.method !== 'GET')) {
        return false;
    }
    const [, id, use_text, asked] = found;
    try {
        await recording_send(app, res, {id, use_id: route_param(use_text), asked});
    }
    catch (error) {
        // Whoever was reading it left before its end
        if (error.code === 'ERR_STREAM_PREMATURE_CLOSE') {
            return true;
        }
        if ((typeof error.status === 'number') || res.headersSent) {
            throw error;
        }
        send_json(res, 500, {error: error.message});
    }
    return true;
}

// `asked` as the end of the address has it: undefined, .cast or /<part>
async function recording_send(app, res, {id, use_id, asked})
{
    const use = token_use_id.RE.test(use_id) ? await token_use_read(app, id, use_id) : null;
    if (use === null) {
        send_json(res, 404, {error: `no use ${use_id} in the history of this token, or no longer`});
        return;
    }
    if (asked === undefined) {
        const recording = await token_recording_read(app, id, use_id);
        const {not_recorded} = use;
        if (recording === null) {
            send_json(res, 404, {error: 'no recording of this use is kept', not_recorded});
            return;
        }
        send_json(res, 200, Object.assign({open: (use.outcome === 'open'), dir: state_place_said(app, token_terminals_dir(app, id)), not_recorded}, recording));
        return;
    }
    const parts = (await token_terminals_read(app, id)).filter(v => (v.use_id === use_id));
    if (asked === '.cast') {
        if (parts.length === 0) {
            send_json(res, 404, {error: 'no recording of this use is kept'});
            return;
        }
        cast_head(res, `${use.asked.term}-${use_id}.cast`);
        await stream.promises.pipeline(stream.Readable.from(cast_whole(parts)), res);
        return;
    }
    const part = parts.find(v => (v.time === asked.slice(1)));
    if (part === undefined) {
        send_json(res, 404, {error: 'no such part of this recording, or no longer: the oldest go first'});
        return;
    }
    const lines = await terminal_cast_lines(part.file);
    cast_head(res, `${use.asked.term}-${use_id}.${part.time}.cast`);
    res.end(lines.map(v => `${v}\n`).join(''));
}

// What a terminal showed is anybody's text: a browser keeps it as a file, and reads no page in it
function cast_head(res, name)
{
    res.writeHead(200, {
        'content-type': 'application/x-asciicast; charset=utf-8',
        'content-disposition': `attachment; filename="${name}"`,
        'x-content-type-options': 'nosniff',
        'cache-control': 'no-store',
    });
}

// The parts one after another, each on a terminal made empty and given its size, at its own time
async function* cast_whole(parts)
{
    const begins_ms = token_use_ms(parts[0].time);
    for (const part of parts) {
        const [head, ...events] = await terminal_cast_lines(part.file);
        if (head === undefined) {
            continue;
        }
        if (part === parts[0]) {
            yield `${head}\n`;
        }
        const from = (token_use_ms(part.time) - begins_ms)/1000;
        if (part !== parts[0]) {
            const {height, width} = JSON.parse(head);
            yield `${JSON.stringify([from, 'r', `${width}x${height}`])}\n${JSON.stringify([from, 'o', '\x1bc'])}\n`;
        }
        yield events.map(v => event_later(v, from)).join('');
    }
}

function event_later(line, from)
{
    const [at, code, text] = JSON.parse(line);
    return `${JSON.stringify([Number((at + from).toFixed(3)), code, text])}\n`;
}

module.exports = recording_route;
