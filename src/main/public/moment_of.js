// A moment whole, for the title of one said short: 25 December 2026 at 23:19:04, by the clock of
// the one who looks
//
//     at    ms, or an ISO string
function moment_of(at)
{
    return new Date(at).toLocaleString('en-GB', {dateStyle: 'long', timeStyle: 'medium'});
}

export default moment_of;
