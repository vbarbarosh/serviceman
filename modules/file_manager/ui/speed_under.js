// The share of the graph's height the speed's label takes on its side of the line: its own
// height and its gap to the line, with a little to spare
const ROOM = 30;

// Whether the speed's label on a copy's graph goes under the dashed line of the speed now. It
// stays on its side while it has room there, and goes over to the other only when it has none:
// a speed going up and down by a little moves the label with the line, never from side to side.
//
//     under   whether the label is under the line now
//     y       the line's height, 0 at the graph's top to 100 at its bottom
function speed_under(under, y)
{
    if (under) {
        return (y <= 100 - ROOM);
    }
    return (y < ROOM);
}

export default speed_under;
