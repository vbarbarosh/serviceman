// What the bar asks before a copy writes over files that are there: the question, and its two
// buttons beside Don't copy, '' for one that has nothing to do.
//
//     ask = {
//         files    how many files would go, null where a folder among them is new there and its
//                  files are not counted; a folder that finds a file in its place is one of them
//         there    how many of them find a file there already
//         newer    how many of these were written later there than here
//         same     how many have one size and one date here and there
//         names    the first of them, [{path, kind, size, mtime_ms, from, standing}]: as it is
//                  there; from, {size, mtime_ms}, as it is here, null for a folder; standing,
//                  newer, same or other
//         unsure   the folders of these names there whose files could not be read; none by default
//     }
//
// {text, rest, over}: rest copies what is not there, over writes over what is
function there_said(ask)
{
    const unsure = (ask.unsure === undefined) ? [] : ask.unsure;
    if ((ask.there === 1) && (unsure.length === 0)) {
        const blocked = blocked_said(ask.names[0]);
        if (blocked !== '') {
            return {text: blocked, rest: rest_said(ask), over: ''};
        }
    }
    const said = [];
    if (ask.there > 0) {
        said.push(`${count_said(ask)} there already${standing_said(ask)}.`);
    }
    if (unsure.length > 0) {
        said.push(unsure_said(unsure, (ask.there > 0)));
        return {text: said.join(' '), rest: '', over: 'Write over what is there'};
    }
    const rest = rest_said(ask);
    const which = (ask.there === 1) ? 'it' : ((rest === '') ? `all ${count_text(ask.there)}` : `the ${count_text(ask.there)}`);
    return {text: said.join(' '), rest, over: `Write over ${which}${(rest === '') ? '' : ' too'}`};
}

// A folder where the file would go, or a file where the folder would: neither takes the other's
// place, so nothing is offered to be written over
function blocked_said(name)
{
    if (name.from === null) {
        return `${name.path} is there already, and it is a file: a folder cannot take its place.`;
    }
    return (name.kind === 'dir') ? `${name.path} is there already, and it is a folder: a file cannot take its place.` : '';
}

function count_said(ask)
{
    if (ask.there === 1) {
        return `${ask.names[0].path} is`;
    }
    if (ask.files === null) {
        return `${count_text(ask.there)} of the files are`;
    }
    return (ask.files === ask.there) ? `All ${count_text(ask.files)} files are` : `${count_text(ask.there)} of the ${count_text(ask.files)} files are`;
}

// How they stand to the ones that would take their place: that some are newer comes before that
// some are the same
function standing_said(ask)
{
    const [count, words] = (ask.newer > 0) ? [ask.newer, 'newer than the copy'] : [ask.same, 'the same by size and date'];
    if (count === 0) {
        return '';
    }
    if (ask.there === 1) {
        return `, ${words}`;
    }
    if (count < ask.there) {
        return `, ${count_text(count)} of them ${words}`;
    }
    return (ask.newer > 0) ? `, all of them ${words}` : `, ${words}`;
}

function unsure_said(unsure, too)
{
    const more = unsure.length - 1;
    if (more === 0) {
        return `${unsure[0]} is there ${too ? 'too' : 'already'}, and which of its files are could not be read.`;
    }
    return `${unsure[0]} and ${count_text(more)} more ${(more === 1) ? 'folder' : 'folders'} are there ${too ? 'too' : 'already'}, and which of their files are could not be read.`;
}

function rest_said(ask)
{
    if (ask.files === null) {
        return 'Copy the rest';
    }
    const rest = ask.files - ask.there;
    if (rest === 0) {
        return '';
    }
    return `Copy the other ${(rest === 1) ? 'one' : count_text(rest)}`;
}

function count_text(count)
{
    return count.toLocaleString('en-US');
}

export default there_said;
