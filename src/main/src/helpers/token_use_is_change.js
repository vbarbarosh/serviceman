// Whether a use may have changed something: anything but a read, and a terminal joined, which is
// a shell
function token_use_is_change(use)
{
    return (typeof use.upgrade === 'string') || ((use.method !== 'GET') && (use.method !== 'HEAD'));
}

module.exports = token_use_is_change;
