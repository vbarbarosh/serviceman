const terminal_keys_reader = require('./terminal_keys_reader');
const terminal_line_at = require('./terminal_line_at');

// The longest a line entered is waited for: a terminal that has not shown it by then is said not
// to have. It is a limit only: a line is told as soon as the terminal shows what became of it.
const WAIT_MS = 60*1000;
// A paste longer than this is no line of text any more: it is told by how many keys it was
const TEXT_MAX = 64*1024;
const PROMPT_MAX = 200;
// The places a line may have begun at that are held at once: the first and the last of them
const PLACES_MAX = 4;
// What stands for each character typed at a prompt that shows how many there were
const RE_MASK = /^[*•●]+$/;
// A program that frames what is typed in it breaks a long line where its frame ends: the spaces
// and the frame are no part of what was typed
const RE_FRAME = /[\s\u2500-\u257f]+/g;

// The lines entered in a terminal, each told once it is known what the terminal showed of it. A
// terminal shows what is typed unless its program hides it, and what is hidden may be a password:
// so a line is told by what stands on the screen, and what does not stand there only by how many
// characters it was. `terminal` is one with no window, which everything shown is drawn in.
//
//     found(line)    {at, end, line, hidden, keys, prompt}, one of line, hidden and keys not null:
//                    line     the line as the terminal showed it; '' for Enter alone
//                    hidden   how many characters were typed that the terminal did not show
//                    keys     how many keys were pressed that make no line the screen can tell:
//                             the arrows of a full-screen program
//                    at, end  when it was entered, in ms, and how: Enter, Ctrl-C, or '' for keys
//                             that no Enter came after
//                    prompt   what stood before the cursor as its first key came, '' for nothing
//
// Answers {typed, drawn, left, is_waiting, close}:
//
//     typed(text, at)  a message of the joiner's, in its order with what is drawn
//     drawn()          what the terminal showed was drawn
//     left()           nobody types any more: what was typed and not entered is told too
//     is_waiting()     whether a line is not told yet
//     close()          the terminal is over: what was not told is told by what there is to go by
//
// How it is known. With the first key of a line the cursor stands where the line will be: the
// text up to it is its prompt. The line feed that answers Enter comes with the cursor on the
// line, and what stands there after the prompt is the line, however it came to be there: typed
// letter by letter, recalled with the arrow up, completed with Tab. A program with a box of its
// own to type in has its cursor anywhere: there a line is known when what was typed was plain
// characters, and the screen holds them once more than before the last of them. When neither
// says it, and the line feed comes with nothing after the prompt, it was hidden.
//
// A key may be taken with no Enter after it, the y of `[y/N]` or the q of a pager, and the line
// begin with the next one, at another prompt. So wherever the cursor is on another line than
// before as a key comes, the line may have begun there: it is looked for at each of its `places`,
// the first one first, and what was typed before the one it is found at is told apart.
function terminal_lines_watch(terminal, found)
{
    let line = null;

    // Pieces of output so far: two moments with the same count had nothing shown between them
    let drawn_count = 0;

    const keys_read = terminal_keys_reader();

    // The lines entered, the oldest first, until a line feed answers each: one told already is
    // here too, for its line feed is not another's
    const entered = [];
    const listeners = [terminal.onLineFeed(line_fed), terminal.buffer.onBufferChange(screen_changed)];
    return {typed, drawn, left, is_waiting, close};

    function typed(text, at) {
        for (const key of keys_read(text)) {
            if (line === null) {
                line = line_begin();
            }
            place_find(line);
            line.at = at;
            if ((key.kind === 'enter') || (key.kind === 'stop') || ((key.kind === 'eof') && (line.places[0].keys === 0))) {
                line_end((key.kind === 'enter') ? 'Enter' : key.name);
                continue;
            }
            for (const place of line.places) {
                key_take(place, key);
            }
        }
    }

    function line_begin() {
        while ((entered.length > 0) && is_passed(entered[0])) {
            entered_drop(1);
        }

        // Typed ahead of the answer to the line before it, its prompt is still to come
        const is_ahead = (entered.length > 0);
        return {at: 0, end: '', places: [place_begin(is_ahead)], is_ahead, is_told: false, has_shown: false, timer: null};
    }

    // Whether the terminal went on from a line that was told: the cursor is not on it any more
    function is_passed(ended) {
        const [place] = ended.places;
        const {marker} = place;
        const {first, last} = line_now(place);
        return ended.is_told && ((marker === null) || (marker.line < first) || (marker.line > last));
    }

    function place_begin(is_ahead) {
        const {before} = line_now();
        return {
            is_ahead,
            prompt: is_ahead ? '' : before,
            // Null on the screen of a full-screen program, which has no lines to go back to
            marker: terminal.registerMarker(0) || null,
            // What was typed from here on, while it was plain characters; null once it was
            // anything else
            text: '',
            keys: 0,
            screen: screen_text(),
            // How many times the screen held the text before the last character of it
            times: 0,
            drawn_count,
        };
    }

    function place_find(line) {
        const last_place = line.places[line.places.length - 1];
        const {marker} = last_place;
        const {first, last} = line_now(last_place);
        if ((line.places[0].keys === 0) || (marker === null) || ((marker.line >= first) && (marker.line <= last))) {
            return;
        }
        line.places.push(place_begin(false));
        if (line.places.length > PLACES_MAX) {
            place_drop(line.places.splice(1, 1)[0]);
        }
    }

    function key_take(place, key) {
        place.keys += (key.kind === 'text') ? Array.from(key.text).length : 1;
        if (place.text === null) {
            return;
        }
        if (key.kind === 'text') {
            place.text = ((place.text.length + key.text.length) > TEXT_MAX) ? null : `${place.text}${key.text}`;
            place.times = (place.text === null) ? 0 : times_of(place.text, screen_text());
            return;
        }

        // Taken back at the end of what was typed, a character is as if never typed; before it
        // stands what somebody else had typed there
        if ((place.text === '') || ((key.kind !== 'erase') && (key.kind !== 'erase_all'))) {
            place.text = null;
            return;
        }
        place.text = (key.kind === 'erase') ? Array.from(place.text).slice(0, -1).join('') : '';
        place.times = times_of(place.text, place.screen);
    }

    // `end` is what ended it; '' when no Enter will come any more
    function line_end(end) {
        const ended = line;
        line = null;
        ended.end = end;
        ended.drawn_count = drawn_count;
        ended.timer = setTimeout(function () {
            entered_drop(entered.indexOf(ended) + 1);
        }, WAIT_MS);
        ended.timer.unref();
        entered.push(ended);
        if (is_blank(ended.places[0]) && ((end !== 'Enter') || (ended.is_ahead === false))) {
            line_blank(ended);
            return;
        }
        for (const place of ended.places) {
            if (is_plain(place) && (is_after_prompt(ended, place) || (times_of(place.text, screen_text()) > place.times))) {
                tell(ended, place, {line: place.text.trimEnd()});
                return;
            }
        }
        const is_nowhere = (ended.places[0].marker === null) && (ended.places[0].text === null);
        if (is_nowhere || ((end === '') && (is_plain(ended.places[0]) === false))) {
            tell(ended, ended.places[0], {keys: ended.places[0].keys});
        }
        else if ((end !== 'Enter') && (end !== '') && (line_answered(ended, line_now) === false)) {
            tell(ended, ended.places[0], {keys: ended.places[0].keys});
        }
    }

    // Nothing but the key that ended it, or spaces; keys that were all taken back are no line
    function line_blank(ended) {
        if (ended.end === '') {
            ended.is_told = true;
            return;
        }
        tell(ended, ended.places[0], {line: ''});
    }

    // Whether the line stands after its prompt, up to the cursor
    function is_after_prompt(ended, place) {
        return (ended.is_ahead === false) && (line_now(place).before === `${place.prompt}${place.text}`);
    }

    // A line feed: the line it ends is the one above the cursor now. It answers the first line
    // it can be the answer to; those entered before that one were passed over, or are to come.
    function line_fed() {
        if (entered.length === 0) {
            return;
        }
        const i = entered.findIndex(v => ((v.is_told === false) && (place_shown(v) !== undefined)));
        if (i !== -1) {
            const ended = entered[i];
            const place = place_shown(ended);
            const is_alone = (line_above(place).text.trimEnd() === place.text.trimEnd());
            line_answered(ended, line_above);

            // Typed while a program runs, a line is shown as it comes, with no prompt; what was
            // sent before it is shown at the next one, and is waited for
            entered_drop(i + 1, is_alone ? entered.slice(0, i).filter(v => v.is_ahead) : []);
            return;
        }
        if (entered[0].is_told || line_answered(entered[0], line_above)) {
            entered_drop(1);
        }
    }

    // The place of a line where what was typed stands, on the line above the cursor
    function place_shown(ended) {
        return ended.places.find(v => (is_plain(v) && (text_after(v, line_above(v)) !== null)));
    }

    // Whether the line on which a line feed came, `fed_at(place)`, is the line entered, which is
    // told by it
    function line_answered(ended, fed_at) {
        for (const place of ended.places) {
            const fed = fed_at(place);
            const how = is_plain(place) ? plain_answered(ended, place, fed) : other_answered(ended, place, fed);
            if (how !== null) {
                tell(ended, place, how);
                return true;
            }
        }
        return false;
    }

    // Plain characters stand on their line, or nowhere: a line typed ahead has no prompt to know
    // that by, and is waited for
    function plain_answered(ended, place, fed) {
        const shown = text_after(place, fed);
        if (shown !== null) {
            return {line: shown};
        }

        // Where the line should stand is nothing, or a mark for each character; or what its
        // program answered, when nothing at all was shown while it was typed
        const rest = rest_after(place, fed);
        const is_silent = (place.drawn_count === ended.drawn_count);
        if ((rest === null) || (is_on(place, fed) === false)) {
            return null;
        }
        const is_nothing = (rest === '') || RE_MASK.test(rest) || (is_silent && (rest[0] !== place.text[0]));
        return is_nothing ? {hidden: Array.from(place.text).length} : null;
    }

    // Enter alone, and a line made with other keys than letters: it is what stands there
    function other_answered(ended, place, fed) {
        const rest = rest_after(place, fed);
        const is_last = (place === ended.places[ended.places.length - 1]);
        if (is_blank(place)) {
            place.prompt = ended.is_ahead ? fed.text : place.prompt;
            return (is_last && ((ended.places.length === 1) || (rest === ''))) ? {line: ''} : null;
        }
        if ((rest !== null) && (rest !== '')) {
            return {line: rest};
        }
        if (is_last === false) {
            return null;
        }
        return ((ended.is_ahead === false) && is_on(place, fed) && (rest === null) && (fed.text.trim() !== '')) ? {line: fed.text.trimEnd()} : {keys: ended.places[0].keys};
    }

    // The screen may hold a line only after it was entered: a program that was sent it all in one
    // message. Several words were put there by the typing; one word may stand there by chance, as
    // a password may be the word of its own prompt, so it is only not said to be hidden.
    function drawn() {
        drawn_count += 1;
        if (is_waiting() === false) {
            return;
        }
        const screen = screen_text();
        for (const ended of entered.filter(v => (v.is_told === false))) {
            const place = ended.places.find(v => (is_plain(v) && (times_of(v.text, screen) > v.times)));
            if (place === undefined) {
                continue;
            }
            ended.has_shown = true;
            if (/\S\s+\S/.test(place.text) || ((ended.end === '') && is_after_prompt(ended, place))) {
                tell(ended, place, {line: place.text.trimEnd()});
            }
        }
    }

    // A full-screen program came or went. The keys it had taken are its own, and its screen is
    // gone, so nothing says any more what stood there.
    function screen_changed() {
        if (terminal.buffer.active.type === 'alternate') {
            return;
        }
        if ((line !== null) && line.places.some(v => (v.marker === null))) {
            line.places[0].text = null;
            for (const place of line.places.splice(1)) {
                place_drop(place);
            }
            line_end('');
        }
        const last = entered.findLastIndex(v => (v.places[0].marker === null));
        entered_drop(last + 1);
    }

    function left() {
        if (line !== null) {
            line_end('');
        }
    }

    function is_waiting() {
        return entered.some(v => (v.is_told === false));
    }

    function close() {
        left();
        entered_drop(entered.length);
        for (const listener of listeners) {
            listener.dispose();
        }
    }

    // The first `count` lines are over, but for the `kept` ones: nothing more will answer them
    function entered_drop(count, kept = []) {
        for (const ended of entered.slice(0, count).filter(v => (kept.includes(v) === false))) {
            entered.splice(entered.indexOf(ended), 1);
            clearTimeout(ended.timer);
            if (ended.is_told === false) {
                tell(ended, ended.places[0], untold(ended, terminal.cols));
            }
            for (const place of ended.places) {
                place_drop(place);
            }
        }
    }

    // The line begun at `place` is known, and what was typed before it is told first
    function tell(ended, place, how) {
        ended.is_told = true;
        const [first] = ended.places;
        const {keys} = first;
        if (place !== first) {
            found(line_of(ended.at, '', first, typed_before(first, place, keys - place.keys)));
        }
        found(line_of(ended.at, ended.end, place, how));
    }

    // What was typed at `first` before the line begun at `place`: it stands there after its
    // prompt, or nothing does, or it cannot be told
    function typed_before(first, place, keys) {
        const text = ((first.text === null) || (place.text === null)) ? null : first.text.slice(0, first.text.length - place.text.length);
        const row = ((first.marker === null) || (first.marker.line === -1)) ? null : terminal_line_at(terminal, first.marker.line);
        const rest = ((text === null) || (row === null)) ? null : rest_after(first, row);
        if (rest === '') {
            return {hidden: keys};
        }
        return ((rest !== null) && rest.startsWith(text)) ? {line: text} : {keys};
    }

    // The line the cursor is on, and what of it is before the cursor; that begun at `place`, when
    // it is one
    function line_now(place = null) {
        const buffer = terminal.buffer.active;
        const row = buffer.baseY + buffer.cursorY;
        const from = from_of(place);
        return Object.assign(terminal_line_at(terminal, row, {from}), {before: terminal_line_at(terminal, row, {from, col: buffer.cursorX}).text});
    }

    // The line above the cursor, which a line feed ended, as the one begun at `place`
    function line_above(place) {
        const buffer = terminal.buffer.active;
        return terminal_line_at(terminal, buffer.baseY + buffer.cursorY - 1, {from: from_of(place)});
    }

    // Everything on the screen as one text with no spaces: what a frame broke in two is whole
    function screen_text() {
        let text = '';

        const buffer = terminal.buffer.active;
        for (let i = buffer.baseY, end = buffer.baseY + terminal.rows; i < end; ++i) {
            const row = buffer.getLine(i);
            text += (row === undefined) ? '' : row.translateToString(true);
        }
        return text.replace(RE_FRAME, '');
    }
}

function line_of(at, end, place, how)
{
    return Object.assign({at, end, line: null, hidden: null, keys: null, prompt: place.prompt.trim().slice(-PROMPT_MAX)}, how);
}

// What is said of a line nothing answered: it was hidden; or no more than how many keys it was,
// when its word stood somewhere on the screen, or a full-screen program took it, or it is too long
// for a row and may have been shown in pieces
function untold(ended, cols)
{
    const [{keys, marker, text}] = ended.places;
    const is_short = (text !== null) && (text.length < cols) && (text.includes('\n') === false);
    return (is_short && (marker !== null) && (ended.places.length === 1) && (ended.has_shown === false)) ? {hidden: Array.from(text).length} : {keys};
}

// What stands on a line after the prompt of a place, or null when its prompt does not stand there
function rest_after(place, fed)
{
    const text = fed.text.trimEnd();
    const prompt = place.prompt.trimEnd();
    return ((prompt !== '') && text.startsWith(prompt)) ? text.slice(place.prompt.length) : null;
}

// What was typed as it stands on a line, or null when it does not: after its prompt; or, that
// being somewhere else, all of the line, or the end of it after a prompt not seen
function text_after(place, fed)
{
    const text = place.text.trimEnd();
    const rest = rest_after(place, fed);
    if (rest !== null) {
        return rest.startsWith(text) ? text : null;
    }
    const line = fed.text.trimEnd();
    return (line.endsWith(text) && /(?:^|\s)$/.test(line.slice(0, -text.length))) ? text : null;
}

// The row the line begun at `place` stands from; null for one typed ahead, which will stand lower
function from_of(place)
{
    return ((place === null) || place.is_ahead || (place.marker === null)) ? null : place.marker.line;
}

function is_on(place, fed)
{
    return (place.marker !== null) && (place.marker.line >= fed.first) && (place.marker.line <= fed.last);
}

function is_plain(place)
{
    return (place.text !== null) && (place.text.trim() !== '');
}

function is_blank(place)
{
    return (place.text !== null) && (place.text.trim() === '');
}

function place_drop(place)
{
    if (place.marker !== null) {
        place.marker.dispose();
    }
}

function times_of(text, screen)
{
    const part = text.replace(RE_FRAME, '');
    return (part === '') ? 0 : screen.split(part).length - 1;
}

module.exports = terminal_lines_watch;
