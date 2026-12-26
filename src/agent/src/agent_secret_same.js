const crypto = require('crypto');

// Whether two secrets are one, in the same time whatever they are; where none is kept (null:
// nobody is told to ask) no caller matches, whatever word it sends
function agent_secret_same(given, wanted)
{
    if (typeof wanted !== 'string') {
        return false;
    }
    const a = Buffer.from(given);
    const b = Buffer.from(wanted);
    return (a.length === b.length) && (a.length > 0) && crypto.timingSafeEqual(a, b);
}

module.exports = agent_secret_same;
