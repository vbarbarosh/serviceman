// The rows of a history and those of the next answer after them. An answer ends where its time is
// up or its rows are enough, in the middle of a program that polls all day too: its uses in the
// next one go on the row they are of (token_uses_read), and it stands for them all.
function token_uses_joined(rows, more)
{
    const out = rows.slice();
    for (const row of more) {
        const i = out.findLastIndex(v => ((row.same !== null) && (v.same !== null) && (v.same.key === row.same.key) && (Date.parse(row.at) >= v.same.from_ms)));
        if (i === -1) {
            out.push(row);
            continue;
        }
        out[i] = Object.assign({}, out[i], {times: out[i].times + row.times, since: row.since, same: row.same});
    }
    return out;
}

export default token_uses_joined;
