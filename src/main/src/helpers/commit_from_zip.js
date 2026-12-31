const fs = require('fs');

const RE_COMMIT = /^[0-9a-f]{40}$/;
const END_SIGNATURE = 0x06054b50;
// The end record of a zip, which says how long the comment after it is
const END_BYTES = 22;
const COMMENT_LENGTH_AT = 20;
const COMMIT_BYTES = 40;

// The commit a zip was made of, or null for a zip that says none: `git archive` writes it as the
// zip's comment, and GitHub makes its zips with it
//
//     zip   the path of the zip
function commit_from_zip(zip)
{
    const tail = Buffer.alloc(END_BYTES + COMMIT_BYTES);
    const fd = fs.openSync(zip, 'r');
    try {
        fs.readSync(fd, tail, 0, tail.length, Math.max(0, fs.fstatSync(fd).size - tail.length));
    }
    finally {
        fs.closeSync(fd);
    }
    const comment = tail.toString('latin1', END_BYTES);
    const is_whole = (tail.readUInt32LE(0) === END_SIGNATURE) && (tail.readUInt16LE(COMMENT_LENGTH_AT) === COMMIT_BYTES);
    return (is_whole && RE_COMMIT.test(comment)) ? comment : null;
}

module.exports = commit_from_zip;
