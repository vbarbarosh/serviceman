// Which place of a list a point is at, its cells laid out in rows: the number of the cell under
// it, or of the nearest in its row, and one past the last after the last cell or under them all
//
//     cells    [{left, top, width, height}], in the list's order, the point in the same measure
function place_in_cells(cells, x, y)
{
    const last = cells[cells.length - 1];
    if ((last === undefined) || (y > last.top + last.height)) {
        return cells.length;
    }

    // The row is the lowest that begins above the point; above them all, the first
    const top = Math.max(cells[0].top, ...cells.map(v => v.top).filter(v => v <= y));
    const place = cells.findIndex(v => (v.top === top) && (x < v.left + v.width));
    if (place !== -1) {
        return place;
    }
    return (top === last.top) ? cells.length : cells.findLastIndex(v => v.top === top);
}

export default place_in_cells;
