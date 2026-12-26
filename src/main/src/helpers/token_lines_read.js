const token_uses_file_read = require('./token_uses_file_read');
const token_uses_files = require('./token_uses_files');
const token_uses_flush = require('./token_uses_flush');
const token_uses_locked = require('./token_uses_locked');
const token_uses_of = require('./token_uses_of');

// The lines entered in the terminal that the use `use_id` of a token joined, the oldest first:
// uses of their own in its history (token_line_add), each after the one that joined it
async function token_lines_read(app, id, use_id)
{
    const uses = token_uses_of(app, id);
    await token_uses_flush(app, id);
    return token_uses_locked(uses, async function () {
        const files = await token_uses_files(app, id, uses);
        const first = Math.max(0, files.findLastIndex(v => (v.time <= use_id)));
        const lines = [];
        for (const file of files.slice(first)) {
            const found = (await token_uses_file_read(app, id, file)).filter(v => (v.terminal === use_id));
            lines.push(...found.reverse());
        }

        // One is told once something answers it, which may be after the next
        return lines.sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
    });
}

module.exports = token_lines_read;
