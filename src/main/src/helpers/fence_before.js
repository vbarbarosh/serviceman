const remote_can = require('./remote_can');

// What of a fence the agent on a machine is from before, in words, or null: it would make one
// without it and say nothing
function fence_before(remote, fence)
{
    if (remote_can(remote, 'term_fence') === false) {
        return 'fenced terminals';
    }
    return (fence.ai_box && (remote_can(remote, 'term_fence_ai_box') === false)) ? 'ai-box in fenced terminals' : null;
}

module.exports = fence_before;
