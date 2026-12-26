// What a terminal answers its program by itself: its kind, its state, where its cursor is, its
// size, its colours, that it got the focus or lost it, what the mouse did. Nobody typed it.
const RE_ANSWER = /\x1b\[[?>=]?[\d;]*(?:c|n|\$y|t)|\x1b\[\d+;\d+R|\x1b\[\?\d*u|\x1b\[[IO]|\x1b\[<[\d;]*[Mm]|\x1b\[M[\s\S]{3}|\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)|\x1bP[^\x1b]*\x1b\\/y;
// A key that sends more than a character: an arrow, Home, F5, or one with Alt held
const RE_KEY = /\x1b\[[0-?]*[ -/]*[@-~]|\x1bO[ -~]|\x1b[^\x1b]|\x1b/y;
const RE_TEXT = /[^\x00-\x1f\x7f]+/y;
const PASTE_BEGIN = '\x1b[200~';
const PASTE_END = '\x1b[201~';

// Those that say what they are; any other control character is a key
const KIND_BY_CHARACTER = {'\r': 'enter', '\n': 'enter', '\x7f': 'erase', '\b': 'erase', '\x15': 'erase_all', '\x03': 'stop', '\x1a': 'stop', '\x1c': 'stop', '\x04': 'eof'};
const NAME_BY_CHARACTER = {'\x03': 'Ctrl-C', '\x1a': 'Ctrl-Z', '\x1c': 'Ctrl-\\', '\x04': 'Ctrl-D'};

// Reads what is typed into a terminal, message after message, as the keys it is:
//
//     text         characters, `text`; a paste is one text, its line breaks in it
//     enter        a line entered
//     erase        the character before the cursor taken back; erase_all, all of the line's
//     stop         Ctrl-C, Ctrl-Z or Ctrl-\, `name`; eof is Ctrl-D
//     key          any other: an arrow, Tab, Esc
//
// What the terminal answered its program by itself is not among them. A paste may come in
// several messages.
//
//     const keys_read = terminal_keys_reader();
//     keys_read('ls\r')    // [{kind: 'text', text: 'ls'}, {kind: 'enter'}]
function terminal_keys_reader()
{
    let is_pasting = false;

    return function (typed) {
        let at = 0;

        const out = [];
        while (at < typed.length) {
            if (is_pasting) {
                const end = typed.indexOf(PASTE_END, at);
                const pasted = typed.slice(at, (end === -1) ? typed.length : end);
                is_pasting = (end === -1);
                at = is_pasting ? typed.length : end + PASTE_END.length;
                out.push({kind: 'text', text: pasted.replace(/\r\n?/g, '\n')});
                continue;
            }
            if (typed.startsWith(PASTE_BEGIN, at)) {
                is_pasting = true;
                at += PASTE_BEGIN.length;
                continue;
            }
            const answer = match_at(RE_ANSWER, typed, at);
            if (answer !== '') {
                at += answer.length;
                continue;
            }
            const text = match_at(RE_TEXT, typed, at);
            if (text !== '') {
                at += text.length;
                out.push({kind: 'text', text});
                continue;
            }
            const character = typed[at];
            if (Object.hasOwn(KIND_BY_CHARACTER, character)) {
                at += 1;
                out.push({kind: KIND_BY_CHARACTER[character], name: NAME_BY_CHARACTER[character]});
                continue;
            }
            const key = match_at(RE_KEY, typed, at);
            at += Math.max(1, key.length);
            out.push({kind: 'key'});
        }
        return out;
    };
}

function match_at(re, text, at)
{
    re.lastIndex = at;
    const found = re.exec(text);
    return (found === null) ? '' : found[0];
}

module.exports = terminal_keys_reader;
