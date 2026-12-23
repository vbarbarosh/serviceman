const RE_TIME = /^(\d{4})(\d\d)(\d\d)_(\d\d)(\d\d)(\d\d)_(\d{3})/;

// The time a use's id or a file of a history begins with, in ms (token_use_time_from_ms)
//
//     '20260102_030405_123_0k3f' → 1767323045123
function token_use_ms(text)
{
    const [, year, month, day, hour, minute, second, ms] = RE_TIME.exec(text).map(Number);
    return Date.UTC(year, month - 1, day, hour, minute, second, ms);
}

module.exports = token_use_ms;
