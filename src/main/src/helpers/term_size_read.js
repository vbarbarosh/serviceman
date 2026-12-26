const remote_call = require('./remote_call');
const term_size_valid = require('../../../helpers/term_size_valid');

// The size a terminal kept on a machine has now, {cols, rows}, or null when its agent does not
// say: one from before it did, or a terminal just being made
async function term_size_read(app, remote, term)
{
    let answer;
    try {
        answer = await remote_call(app, remote, 'term_list', {});
    }
    catch {
        return null;
    }
    const found = Array.isArray(answer.items) ? answer.items.find(v => (v.name === term)) : undefined;
    return ((found !== undefined) && term_size_valid(found.cols, found.rows)) ? {cols: found.cols, rows: found.rows} : null;
}

module.exports = term_size_read;
