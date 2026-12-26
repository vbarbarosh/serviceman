// The day that stands over a line in a list of them, Saturday 26 December: over the first line
// of each day and the first of the list, '' over any other. A line itself says the hour alone.
//
//     rows    lines as line_row gives them, oldest first
//     i       which of them
function line_day_over(rows, i)
{
    const at = new Date(rows[i].time_ms);
    if ((i > 0) && (new Date(rows[i - 1].time_ms).toDateString() === at.toDateString())) {
        return '';
    }
    return at.toLocaleDateString('en-GB', {weekday: 'long', day: 'numeric', month: 'long'});
}

export default line_day_over;
