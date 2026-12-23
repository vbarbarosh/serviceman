const fs = require('fs');
const object_from_line = require('../../../helpers/object_from_line');
const path = require('path');
const token_uses_dir = require('./token_uses_dir');

// How much a token was used, by the hour, as counts.json beside its history keeps it: when it
// was last used, and for each hour, in UTC, how many uses, how many of them may have changed
// something, were refused, failed, and the bytes sent to serviceman and back.
//
//     {used_at: '2026-12-23T15:41:07.123Z',
//      hours: {'2026-12-23T15': {uses: 120, changes: 14, refused: 0, failed: 2, in: 5120, out: 88064}}}
//
// A file that is missing or broken is a token not used yet; the lines beside it stay as they are.
function token_uses_counts_read(app, id)
{
    let text = '';
    try {
        text = fs.readFileSync(path.join(token_uses_dir(app, id), 'counts.json'), 'utf8');
    }
    catch {
        text = '';
    }
    const kept = object_from_line(text);
    const hours = ((kept !== null) && (kept.hours !== null) && (typeof kept.hours === 'object')) ? kept.hours : {};
    return {used_at: ((kept !== null) && (typeof kept.used_at === 'string')) ? kept.used_at : null, hours};
}

module.exports = token_uses_counts_read;
