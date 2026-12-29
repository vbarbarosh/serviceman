// The time docker keeps with a line, always as long, so two of them compare as text
const RE_TIMED = /^(\d{4}-\d\d-\d\dT\S+) ?(.*)$/;

// The lines `docker logs --timestamps` gave, without their times, in the order the container printed
// them: what came on stdout and what came on stderr are told apart from each other, and the times put
// them together again
//
//     answer  {stdout, stderr}, as docker_shell gives them
function docker_lines_in_order(answer)
{
    const lines = lines_timed(answer.stdout).concat(lines_timed(answer.stderr));
    lines.sort((a, b) => (a.at === b.at) ? 0 : ((a.at < b.at) ? -1 : 1));
    return lines.map(v => v.text);
}

// A line with no time of its own, one a progress meter drew over, is of the time before it
function lines_timed(text)
{
    let at = '';

    const out = [];
    for (const line of text.split('\n')) {
        const found = RE_TIMED.exec(line);
        at = (found === null) ? at : found[1];
        out.push({at, text: (found === null) ? line : found[2]});
    }
    return out;
}

module.exports = docker_lines_in_order;
