// One thing at a time with the files of a token's history: lines written, a full file packed,
// the history read. Each waits for the one before it, whether that one worked or failed.
function token_uses_locked(uses, fn)
{
    const out = uses.lock.then(fn, fn);
    uses.lock = out.then(nothing, nothing);
    return out;
}

function nothing()
{
    return null;
}

module.exports = token_uses_locked;
