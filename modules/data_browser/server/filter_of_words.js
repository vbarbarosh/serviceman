// How deep into a document its fields are looked through, an object or an array a level
const LEVELS = 10;
const RE_UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

// The filter that finds a find's words, as a person could type it into the box: every word in
// some column of a row, or in some field of a document, wherever each is, read as text, upper and
// lower case alike. The columns of a SQL table are its engine's to name, all but those of binary
// data, whose bytes are no words and are slow to read.
//
//     await filter_of_words(['ann', '50%'], 'customers', adapter)
//     // ("name"::text ILIKE '%ann%' ESCAPE '!' OR "note"::text ILIKE '%ann%' ESCAPE '!')
//     // AND ("name"::text ILIKE '%50!%%' ESCAPE '!' OR "note"::text ILIKE '%50!%%' ESCAPE '!')
async function filter_of_words(words, collection, adapter)
{
    if (adapter.engine === 'mongodb') {
        return JSON.stringify({$expr: {$and: words.map(v => value_has('$$ROOT', v, LEVELS))}});
    }
    const table = await adapter.document({collection, id: null});
    const columns = table.columns.filter(v => (table.binary.includes(v) === false));
    if (columns.length === 0) {
        return '1 = 0';
    }
    return words.map(v => `(${columns.map(vv => column_has(adapter.engine, vv, v)).join(' OR ')})`).join('\nAND ');
}

// A column has a word in it, in the engine's own SQL. MySQL reads a backslash in quotes as an
// escape: its text goes in hex
function column_has(engine, column, word)
{
    const pattern = `%${word.replace(/[!%_]/g, '!$&')}%`;
    if (engine === 'mysql') {
        return `CAST(\`${column.replace(/`/g, '``')}\` AS CHAR) LIKE _utf8mb4 X'${Buffer.from(pattern, 'utf8').toString('hex')}' ESCAPE '!'`;
    }
    const name = `"${column.replace(/"/g, '""')}"`;
    const text = `'${pattern.replace(/'/g, '\'\'')}'`;
    return (engine === 'postgresql') ? `${name}::text ILIKE ${text} ESCAPE '!'` : `${name} LIKE ${text} ESCAPE '!'`;
}

// A value of a document has a word in it, a MongoDB expression: an object or an array when one of
// its own values does, down to `levels`
function value_has(value, word, levels)
{
    if (levels === 0) {
        return text_has(value, word);
    }
    const name = `v${levels}`;
    const values = {$cond: [{$isArray: value}, value, {$map: {input: {$objectToArray: value}, in: '$$this.v'}}]};
    return {$cond: [{$in: [{$type: value}, ['object', 'array']]}, {$anyElementTrue: {$map: {input: values, as: name, in: value_has(`$$${name}`, word, levels - 1)}}}, text_has(value, word)]};
}

// Any other value, read as text, has a word in it: an id's text is its hex, a date's its ISO. Binary
// data, which MongoDB does not read so, is a UUID typed whole, or has no word
function text_has(value, word)
{
    const regex = word.replace(/[\\^$.*+?()[\]{}|]/g, '\\$&');
    const uuid = {$binary: {base64: Buffer.from(word.replace(/-/g, ''), 'hex').toString('base64'), subType: '04'}};
    return {$cond: [
        {$eq: [{$type: value}, 'binData']},
        RE_UUID.test(word) ? {$eq: [value, uuid]} : false,
        {$regexMatch: {input: {$convert: {input: value, to: 'string', onError: '', onNull: ''}}, regex, options: 'i'}},
    ]};
}

module.exports = filter_of_words;
