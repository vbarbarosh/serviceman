const token_use_view = require('./token_use_view');
const token_uses_file_read = require('./token_uses_file_read');
const token_uses_files = require('./token_uses_files');
const token_uses_flush = require('./token_uses_flush');
const token_uses_locked = require('./token_uses_locked');
const token_uses_of = require('./token_uses_of');

// One use of a token by its id, as the page shows it (token_use_view), or null when its
// history has none such, or no longer
async function token_use_read(app, id, use_id)
{
    const uses = token_uses_of(app, id);
    await token_uses_flush(app, id);
    return token_uses_locked(uses, async function () {
        const files = await token_uses_files(app, id, uses);
        const file = files.findLast((v, i) => ((v.time <= use_id) || (i === 0)));
        if (file === undefined) {
            return null;
        }
        const found = (await token_uses_file_read(app, id, file)).find(v => (v.id === use_id));
        return (found === undefined) ? null : token_use_view(app, found);
    });
}

module.exports = token_use_read;
