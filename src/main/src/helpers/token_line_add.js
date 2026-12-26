const fs = require('fs');
const log_event = require('./log_event');
const path = require('path');
const private_dir_make = require('./private_dir_make');
const token_line_said = require('./token_line_said');
const token_terminals_dir = require('./token_terminals_dir');
const token_terminals_of = require('./token_terminals_of');
const token_use_add = require('./token_use_add');
const token_use_id = require('./token_use_id');
const token_uses_count = require('./token_uses_count');
const token_uses_locked = require('./token_uses_locked');

const FILE_MODE = 0o600;
// A longer line, a paste, is cut here in the history, whose rows are read a page at a time;
// commands.log has it whole
const LINE_MAX = 1000;
// A disk that takes no line says so in the log this often at most
const ERROR_WAIT_MS = 60*1000;
// What a terminal, a pager or an editor does something of its own at: a break or an escape in a
// line entered would pass for another line of the file, and a mark that turns the text around
// for another command
const RE_UNSEEN = /[\x00-\x1f\x7f-\x9f\u200e\u200f\u2028-\u202e\u2066-\u2069]/g;

// A line entered in a terminal joined with a token (terminal_lines_watch), kept twice: in the
// token's history, as a use of its own with the use the terminal was joined by, `terminal`, and
// what is known of the line, `typed` (token_line_said); and at the end of the token's
// commands.log, for `grep` and `tail -f`:
//
//     2026-01-02T03:04:05.123Z vps1 work $ npm test
//     2026-01-02T03:04:09.456Z vps1 work * 14 characters typed, not shown, at "[sudo] password for user:"
//
// After `$` a line as the terminal showed it, after `*` what is said of one there is no such
// text of, so nobody can type a line that passes for the other kind.
//
//     about   {token, use, remote, term}, as terminal_record_begin has them
function token_line_add(app, about, line)
{
    const {token, use} = about;
    const typed = {};
    for (const name of ['line', 'hidden', 'keys']) {
        if (line[name] !== null) {
            typed[name] = line[name];
        }
    }
    if ((line.prompt !== '') && ((line.line === null) || (line.line === ''))) {
        typed.prompt = line.prompt;
    }
    if (line.end !== 'Enter') {
        typed.end = (line.end === '') ? 'none' : line.end;
    }
    log_add(app, about, line.at, typed);
    if ((line.line !== null) && (line.line.length > LINE_MAX)) {
        typed.line = `${line.line.slice(0, LINE_MAX)}…`;
    }
    const entered = {
        id: token_use_id(line.at),
        at: new Date(line.at).toISOString(),
        method: use.method,
        upgrade: use.upgrade,
        path: use.path,
        right: use.right,
        remote: use.remote,
        asked: use.asked,
        terminal: use.id,
        typed,
        status: use.status,
        from: use.from,
        agent: use.agent,
        group: use.group,
    };
    token_uses_count(app, token.id, entered, {uses: 1, changes: 1});
    token_use_add(app, token.id, entered);
}

async function log_add(app, about, at, typed)
{
    const terminals = token_terminals_of(app);
    const dir = token_terminals_dir(app, about.token.id);
    const mark = ((typed.line === undefined) || (typed.line === '') || (typed.end !== undefined)) ? '*' : '$';
    const text = [new Date(at).toISOString(), about.remote, about.term, mark, token_line_said(typed)].map(shown).join(' ');
    try {
        await token_uses_locked(terminals, async function () {
            await private_dir_make(dir);
            await fs.promises.appendFile(path.join(dir, 'commands.log'), `${text}\n`, {mode: FILE_MODE});
        });
    }
    catch (error) {
        if ((Date.now() - terminals.error_at) >= ERROR_WAIT_MS) {
            terminals.error_at = Date.now();
            log_event(app, 'terminal_commands_error', {token: about.token.id, use: about.use.id, reason: error.message});
        }
    }
}

// The characters that are not seen, written out: \n, \x1b, \u202e
function shown(text)
{
    return text.replace(RE_UNSEEN, function (character) {
        const code = character.charCodeAt(0);
        const known = {'\n': '\\n', '\r': '\\r', '\t': '\\t'}[character];
        if (known !== undefined) {
            return known;
        }
        return (code < 0x100) ? `\\x${code.toString(16).padStart(2, '0')}` : `\\u${code.toString(16)}`;
    });
}

module.exports = token_line_add;
