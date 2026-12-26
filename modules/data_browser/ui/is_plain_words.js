// What makes a text typed into Find a SQL condition whatever its table has: a comparison, a LIKE
// with its text, IS NULL or IN (…
const RE_CONDITION = /[=<>]|\blike\s*'|\bis\s+(?:not\s+)?null\b|\bin\s*\(/i;
// And what does with a column of the table named beside it: NOT active, name ~ '^A'
const RE_BESIDE_COLUMN = /[~?@&|('"]|\b(?:and|or|not|is|in|i?like|between|regexp|rlike|glob|match|similar|isnull|notnull)\b/i;

// Whether what is typed into Find is plain words, looked for in every column, and no condition,
// or no filter, of the engine's own. A MongoDB's filter is a document in braces, and anything else
// is words. A SQL condition compares, or names a column beside a word of SQL: `columns` are the
// table's. A name or a sign with neither is words, an o'neil, an e-mail, a date, a phone number.
//
//     is_plain_words('ann lee', ['name', 'active'], true)          // true
//     is_plain_words('NOT active', ['name', 'active'], true)       // false
//     is_plain_words('{name: \'ann\'}', [], false)                   // false
function is_plain_words(text, columns, is_sql)
{
    const typed = text.trim();
    if (typed === '') {
        return false;
    }
    if (is_sql === false) {
        return typed.startsWith('{') === false;
    }
    if (RE_CONDITION.test(typed)) {
        return false;
    }
    const names = columns.map(v => v.toLowerCase());
    const named = typed.toLowerCase().split(/[\s(),!]+/).some(v => names.includes(v.replace(/^["`]|["`]$/g, '')));
    return (named && RE_BESIDE_COLUMN.test(typed)) === false;
}

export default is_plain_words;
