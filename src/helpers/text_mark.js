const crypto = require('crypto');

const MARK_LENGTH = 12;

// A text as a short hash, by which two of them are told apart without either being shown
function text_mark(text)
{
    return crypto.createHash('sha256').update(text).digest('hex').slice(0, MARK_LENGTH);
}

module.exports = text_mark;
