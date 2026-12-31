const token_fence = require('./token_fence');

// Why a token other than the owner's may not do this, in words that end "the token … ", or null
// when it may. `right` is what control_route_right says the request needs; a token holds it
// with the right it is under too, or one of them: files reads the files as files_read does; and
// with `right.fenced`, which goes no further than the token's fence (token_fence). `right.fence` is
// the fence an open shell was let in with: once the token has another, it shows folders that are
// the token's no more.
function control_token_refusal(right, token)
{
    if (right === null) {
        return 'has no right to this';
    }
    const under = [].concat(right.under || [], right.fenced || []).some(v => token.rights.includes(v));
    if ((token.rights.includes(right.right) === false) && (under === false)) {
        return `may not ${right.said}`;
    }
    if ((right.remote !== null) && (token.remotes.includes('*') === false) && (token.remotes.includes(right.remote) === false)) {
        return `may not see ${right.remote}`;
    }
    const fence = token_fence(token);
    if ((right.fence !== undefined) && (fence !== null) && (JSON.stringify(right.fence) !== JSON.stringify(fence))) {
        return 'has other folders for its terminals now';
    }
    return null;
}

module.exports = control_token_refusal;
