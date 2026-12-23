const token_uses_flush = require('./token_uses_flush');
const token_uses_of = require('./token_uses_of');

// How long a line waits for others to be written with it
const WAIT_MS = 500;

// One line of a token's history: a use that ended, or one that is open for a while already.
// What it has nothing to say of is left out of it.
function token_use_add(app, id, use)
{
    const uses = token_uses_of(app, id);
    uses.queue.push({id: use.id, text: `${JSON.stringify(use, value_said)}\n`});
    if (uses.timer !== null) {
        return;
    }
    uses.timer = setTimeout(function () {
        token_uses_flush(app, id);
    }, WAIT_MS);

    // The process does not stay up for it: leaving, it writes what waits (token_uses_close)
    uses.timer.unref();
}

function value_said(name, value)
{
    return ((value === null) || (value === '')) ? undefined : value;
}

module.exports = token_use_add;
