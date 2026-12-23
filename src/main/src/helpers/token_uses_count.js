const token_uses_of = require('./token_uses_of');

// Adds to what an hour of a token's uses counts (token_uses_counts_read): the hour the use
// began in, whenever it ends
//
//     token_uses_count(app, id, use, {uses: 1, changes: 1})
function token_uses_count(app, id, use, more)
{
    const uses = token_uses_of(app, id);
    const name = use.at.slice(0, 13);
    if (uses.counts.hours[name] === undefined) {
        uses.counts.hours[name] = {uses: 0, changes: 0, refused: 0, failed: 0, in: 0, out: 0};
    }
    for (const [key, value] of Object.entries(more)) {
        uses.counts.hours[name][key] += value;
    }
    if ((uses.counts.used_at === null) || (use.at > uses.counts.used_at)) {
        uses.counts.used_at = use.at;
    }
    uses.counts_changed = true;
}

module.exports = token_uses_count;
