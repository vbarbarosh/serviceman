// A moment as the history of a token's uses writes it, in the ids of the uses and the names of
// its files: in UTC, to the millisecond, so they sort as they came
//
//     token_use_time_from_ms(1767323045123)    // '20260102_030405_123'
function token_use_time_from_ms(ms)
{
    return new Date(ms).toISOString().replace(/[-:Z]/g, '').replace(/[T.]/g, '_');
}

module.exports = token_use_time_from_ms;
