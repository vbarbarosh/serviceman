// What a machine's agent says of a path outside the token's folders (agent_fs_path), and of a
// terminal outside its fence (agent_term_own): serviceman passes it on as a 502 or a 400, as it
// does anything a machine could not do, and it is a refusal still
const RE_OUTSIDE = / is outside the folders this token may use$| is not one of this token's$/;

// How a use of a token went:
//
//     open       it is going on: a shell, a folder watched, a big file
//     refused    it asked for what the token may not do
//     failed     it was let in and got an error, or no answer at all
//     ok         it was done
function token_use_outcome(use)
{
    const error = (typeof use.error === 'string') ? use.error : null;
    if (use.open === true) {
        return 'open';
    }
    if ((use.refused === true) || (use.status === 403) || ((error !== null) && RE_OUTSIDE.test(error))) {
        return 'refused';
    }
    return ((typeof use.status !== 'number') || (use.status >= 400) || (error !== null)) ? 'failed' : 'ok';
}

module.exports = token_use_outcome;
