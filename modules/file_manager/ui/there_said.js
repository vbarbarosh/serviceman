// What the bar asks before a copy writes over files that are there: the question, and its two
// buttons beside Cancel, '' for one that has nothing to do.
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
        said.push(`${count_said(ask)}${standing_said(ask)}`);
    }
    if (unsure.length > 0) {
        said.push(unsure_said(unsure));
        return {text: said.join('; '), rest: '', over: 'Overwrite'};
    }
    return {text: said.join('; '), rest: rest_said(ask), over: 'Overwrite'};
}

// A folder where the file would go, or a file where the folder would: neither takes the other's
// place, so nothing is offered to be written over
function blocked_said(name)
{
    if (name.from === null) {
        return `${name.path} exists and is a file`;
    }
    return (name.kind === 'dir') ? `${name.path} exists and is a folder` : '';
}

function count_said(ask)
{
    if (ask.there === 1) {
        return `${ask.names[0].path} exists`;
    }
    if (ask.files === null) {
        return `${count_text(ask.there)} files exist`;
    }
    return (ask.files === ask.there) ? `All ${count_text(ask.files)} files exist` : `${count_text(ask.there)} of ${count_text(ask.files)} files exist`;
}

// How they stand to the ones that would take their place: that some are newer comes before that
// some are the same
function standing_said(ask)
{
    const [count, words] = (ask.newer > 0) ? [ask.newer, 'newer'] : [ask.same, 'same'];
    if (count === 0) {
        return '';
    }
    if (ask.there === 1) {
        return `, ${words}`;
    }
    return (count < ask.there) ? `, ${count_text(count)} ${words}` : `, all ${words}`;
}

function unsure_said(unsure)
{
    const more = unsure.length - 1;
    return (more === 0) ? `${unsure[0]} exists, contents unknown` : `${unsure[0]} and ${count_text(more)} more exist, contents unknown`;
}

// Every file finds its place taken: there is no rest to copy
function rest_said(ask)
{
    return (ask.files === ask.there) ? '' : 'Skip existing';
}

function count_text(count)
{
    return count.toLocaleString('en-US');
}

export default there_said;
