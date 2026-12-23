const token_use_time_from_ms = require('./token_use_time_from_ms');

// Four letters and digits tell apart the uses of one millisecond
const COUNT_LETTERS = 4;
const COUNT_END = Math.pow(36, COUNT_LETTERS);

let count = 0;

// The id of a use that begins at `ms`: its time, which finds the file it is in (token_uses_flush),
// and a count
//
//     token_use_id(1767323045123)    // '20260102_030405_123_0k3f'
function token_use_id(ms)
{
    count = (count + 1) % COUNT_END;
    return `${token_use_time_from_ms(ms)}_${count.toString(36).padStart(COUNT_LETTERS, '0')}`;
}

token_use_id.RE = /^\d{8}_\d{6}_\d{3}_[0-9a-z]{4}$/;

module.exports = token_use_id;
