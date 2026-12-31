const control_tokens_read = require('./control_tokens_read');
const token_fence = require('./token_fence');
const token_uses_retired = require('./token_uses_retired');

// A machine's kept terminals (term_list) as whoever asks sees them: a token whose terminals are
// fenced sees those of its own fence alone; one with the whole of them, all as they are; the owner,
// with no token here, all too, each fenced one with the label of its token, `opened_with`
async function terminals_seen(app, token, items)
{
    const fence = token_fence(token);
    if (fence !== null) {
        return items.filter(v => v.fence && (v.fence.token === fence.token));
    }
    if ((token !== undefined) && (token !== null)) {
        return items;
    }
    const labels = new Map(control_tokens_read(app).map(v => [v.id, v.label]));
    if (items.some(v => v.fence && (labels.has(v.fence.token) === false))) {
        for (const retired of await token_uses_retired(app)) {
            labels.set(retired.id, `${retired.label}, revoked since`);
        }
    }
    return items.map(v => (v.fence && labels.has(v.fence.token)) ? Object.assign({}, v, {opened_with: labels.get(v.fence.token)}) : v);
}

module.exports = terminals_seen;
