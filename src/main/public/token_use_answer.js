// How a use of a token was answered, as its pill says it: {tone, text}. An answer is its status,
// as serviceman gave it; a terminal joined has none, and one cut short or refused says that. A
// line entered in a terminal is answered there.
function token_use_answer(use)
{
    if (use.outcome === 'open') {
        return {tone: 'acc', text: 'open'};
    }
    if (use.outcome === 'refused') {
        return {tone: 'bad', text: 'refused'};
    }
    if (typeof use.terminal === 'string') {
        return {tone: 'run', text: 'typed'};
    }
    if (use.outcome === 'ok') {
        return {tone: 'run', text: (use.upgrade === null) ? String(use.status) : 'joined'};
    }
    if (use.status === null) {
        return {tone: 'busy', text: 'no response'};
    }
    return {tone: 'busy', text: (use.upgrade === null) ? String(use.status) : 'not joined'};
}

export default token_use_answer;
