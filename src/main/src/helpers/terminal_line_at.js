// The line of a terminal that the row `row` of its buffer is a part of, however many rows it
// takes: {text, first, last}, from the row `first` to the row `last`.
//
//     col     up to this column of `row` alone: what stands before the cursor, its spaces too
//     from    the row a line that is typed began on. A shell that draws such a line again goes to
//             the next row by itself, and the terminal does not know that row for a part of the
//             line: so below `from` a row that is full to its end goes on in the next one.
function terminal_line_at(terminal, row, {col = null, from = null} = {})
{
    let first = row;
    let last = row;
    let text = '';

    const buffer = terminal.buffer.active;
    while ((first > 0) && is_continued(buffer, first, from)) {
        first -= 1;
    }
    while ((col === null) && is_continued(buffer, last + 1, from)) {
        last += 1;
    }
    for (let i = first; i <= last; ++i) {
        const line = buffer.getLine(i);
        if (line === undefined) {
            continue;
        }
        if (i === last) {
            text += (col === null) ? line.translateToString(true) : line.translateToString(false, 0, col);
            continue;
        }
        text += line.translateToString(false, 0, line.length - (is_short(line, buffer.getLine(i + 1)) ? 1 : 0));
    }
    return {text, first, last};
}

// Whether the line of the row before `row` goes on in it
function is_continued(buffer, row, from)
{
    const line = buffer.getLine(row);
    const before = buffer.getLine(row - 1);
    if ((line === undefined) || (before === undefined)) {
        return false;
    }
    return line.isWrapped || ((from !== null) && (row > from) && (is_short(before, line) || (is_empty(before.getCell(before.length - 1)) === false)));
}

// A letter two columns wide has no room in the last one: it stands on the next row, and the cell
// left before it is no space of the line. A shell fills that cell with a space, which looks as one
// typed there: between two wide letters it is taken for the shell's.
function is_short(line, next)
{
    const cell = line.getCell(line.length - 1);
    const is_filled = (cell.getChars() === ' ') && (line.getCell(line.length - 3).getWidth() === 2);
    return (next.getCell(0).getWidth() === 2) && (is_empty(cell) || is_filled);
}

// Nothing was written there; the second half of a wide letter is not empty
function is_empty(cell)
{
    return (cell.getChars() === '') && (cell.getWidth() === 1);
}

module.exports = terminal_line_at;
