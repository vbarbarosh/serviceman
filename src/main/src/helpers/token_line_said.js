const plural = require('@vbarbarosh/node-helpers/src/plural');

// A line entered in a terminal, `typed` as its use has it (token_line_add), in words: the line
// as the terminal showed it, or what there is to say of one it did not show. `end` is what ended
// it when Enter did not, 'none' for keys no Enter came after; `prompt` what stood before it.
//
//     {line: 'npm test'}                                   npm test
//     {prompt: 'Go on? [Y/n]'}                             Enter alone, at "Go on? [Y/n]"
//     {line: 'npm sta', end: 'Ctrl-C'}                     "npm sta", then Ctrl-C
//     {hidden: 14, prompt: '[sudo] password for user:'}    14 characters typed, not shown, at "[sudo] password for user:"
//     {keys: 5}                                            5 keys, seen in the recording
function token_line_said(typed)
{
    const is_blank = ((typed.line === undefined) || (typed.line === '')) && (typed.hidden === undefined) && (typed.keys === undefined);
    const at = (typed.prompt === undefined) ? '' : `, at ${JSON.stringify(typed.prompt)}`;
    if (typed.end === undefined) {
        return is_blank ? `Enter alone${at}` : what_of(typed, at);
    }
    if (is_blank) {
        return `${typed.end} alone${at}`;
    }
    const what = (typed.line === undefined) ? what_of(typed, at) : JSON.stringify(typed.line);
    return `${what}, ${(typed.end === 'none') ? 'without Enter' : `then ${typed.end}`}`;
}

function what_of(typed, at)
{
    if (typed.hidden !== undefined) {
        return `${plural(typed.hidden, '# character', '# characters')} typed, not shown${at}`;
    }
    if (typed.keys !== undefined) {
        return `${plural(typed.keys, '# key', '# keys')}, seen in the recording`;
    }
    return typed.line;
}

module.exports = token_line_said;
