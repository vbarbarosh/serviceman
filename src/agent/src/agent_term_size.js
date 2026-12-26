const fs = require('fs');
const term_size_valid = require('../../helpers/term_size_valid');

// The size of a terminal kept on this machine, {cols, rows}, by the file its holder takes it from,
// `<base>.size`: written as the terminal starts and with each size it is given. Both null for one
// started by an agent from before that, and not given a size since.
function agent_term_size(base)
{
    let text;
    try {
        text = fs.readFileSync(`${base}.size`, 'utf8');
    }
    catch {
        text = '';
    }
    const [cols, rows] = text.trim().split(' ').map(Number);
    return term_size_valid(cols, rows) ? {cols, rows} : {cols: null, rows: null};
}

module.exports = agent_term_size;
