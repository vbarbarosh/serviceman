const crypto = require('crypto');

// The longest name a disk takes, in bytes: ext4, xfs, btrfs and zfs alike
const NAME_BYTES = 255;

// What a file is called until its last byte is in: its own name behind a dot, so a listing hides
// it with the other dot files, and `end` after it. A name too long for that has its hash there
// instead: the same every time, so a copy that was cut finds its part again, and no other's
function agent_part_name(name, end)
{
    const out = `.${name}${end}`;
    if (Buffer.byteLength(out) <= NAME_BYTES) {
        return out;
    }
    return `.${crypto.createHash('sha256').update(name).digest('hex')}${end}`;
}

module.exports = agent_part_name;
