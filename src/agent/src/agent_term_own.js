// Throws unless whoever asks may have the terminal `found`: with a fence, those opened in its own,
// by the same token; with none, every terminal kept here
function agent_term_own(found, fence)
{
    if ((fence === undefined) || (fence === null)) {
        return;
    }
    if (!found.fence || (found.fence.token !== fence.token)) {
        throw Object.assign(new Error(`EACCES: the terminal ${found.name} is not one of this token's`), {code: 'EACCES'});
    }
}

module.exports = agent_term_own;
