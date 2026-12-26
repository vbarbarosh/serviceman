const token_terminals_of = require('./token_terminals_of');

// Adds to what a token's recordings take: `bytes` more, in a part begun at `time`
function token_terminals_size_add(app, id, time, bytes)
{
    const {sizes_by_id} = token_terminals_of(app);
    const size = sizes_by_id.get(id);
    if (size === undefined) {
        sizes_by_id.set(id, {bytes, since: time});
        return;
    }
    size.bytes += bytes;
    size.since = (time < size.since) ? time : size.since;
}

module.exports = token_terminals_size_add;
