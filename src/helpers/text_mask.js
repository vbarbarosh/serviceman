// A value shorter than this is in half of what a program prints: `1`, `on`
const LENGTH_MIN = 4;

// What a program printed, for others to read: each of the values kept for it is *** in there
//
//     text_mask('signed in with perm:YWJj', ['perm:YWJj'])
//     'signed in with ***'
function text_mask(text, values)
{
    let out = text;

    // The longest first: one that holds another is masked whole
    for (const value of values.filter(v => (v.length >= LENGTH_MIN)).sort((a, b) => b.length - a.length)) {
        out = out.replaceAll(value, () => '***');
    }
    return out;
}

module.exports = text_mask;
