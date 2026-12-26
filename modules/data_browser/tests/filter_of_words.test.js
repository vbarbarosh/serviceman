const assert = require('assert');
const ejson_from_text = require('../server/ejson_from_text');
const filter_of_words = require('../server/filter_of_words');
const test = require('node:test');

test('each word is looked for in every column read as text, the engine\'s own way, binary data left out', async function () {
    const asks = [];
    function adapter_of(engine) {
        return {engine, document: async function (ask) {
            asks.push(ask);
            return {item: null, columns: ['id', 'the "name"', 'a`b', 'photo'], binary: ['photo']};
        }};
    }
    assert.strictEqual(await filter_of_words(['ann', 'o\'neil_50%!'], 'people', adapter_of('postgresql')), [
        '("id"::text ILIKE \'%ann%\' ESCAPE \'!\' OR "the ""name"""::text ILIKE \'%ann%\' ESCAPE \'!\' OR "a`b"::text ILIKE \'%ann%\' ESCAPE \'!\')',
        'AND ("id"::text ILIKE \'%o\'\'neil!_50!%!!%\' ESCAPE \'!\' OR "the ""name"""::text ILIKE \'%o\'\'neil!_50!%!!%\' ESCAPE \'!\' OR "a`b"::text ILIKE \'%o\'\'neil!_50!%!!%\' ESCAPE \'!\')',
    ].join('\n'));
    assert.deepStrictEqual(asks, [{collection: 'people', id: null}]);

    const hex = Buffer.from('%C:\\tmp%', 'utf8').toString('hex');
    assert.strictEqual(await filter_of_words(['C:\\tmp'], 'people', adapter_of('mysql')), `(CAST(\`id\` AS CHAR) LIKE _utf8mb4 X'${hex}' ESCAPE '!' OR CAST(\`the "name"\` AS CHAR) LIKE _utf8mb4 X'${hex}' ESCAPE '!' OR CAST(\`a\`\`b\` AS CHAR) LIKE _utf8mb4 X'${hex}' ESCAPE '!')`);
    assert.strictEqual(await filter_of_words(['ann'], 'photos', {engine: 'mysql', document: () => Promise.resolve({columns: ['photo'], binary: ['photo']})}), '1 = 0');
});

test('a document is found by a word in a field of it, however deep, an id or a number too, and by no name of a field', async function () {
    const document = {_id: {$oid: '6b2f7841b5cdeacdacbf7c7f'}, total: 12.5, customer: {name: 'Ann Lee', address: {city: 'Berlin'}}, lines: [{sku: 'A-7'}, {sku: 'B.7'}], note: null, batch: {$binary: {base64: 'bSFt0NHPQ3a4xOX2kwjERQ==', subType: '04'}}};
    const found = {};
    for (const words of ['berlin', 'ANN berlin', 'a-7', 'b.7', 'a.7', '12.5', '6b2f7841', 'city', 'null', '(x', '$', 'berlin oslo', '6d216dd0-d1cf-4376-b8c4-e5f69308c445', '6d216dd0', 'bSFt0NHPQ3a4']) {
        const text = await filter_of_words(words.split(' '), 'orders', {engine: 'mongodb'});
        found[words] = value_of(ejson_from_text(text).$expr, {$ROOT: document});
    }
    assert.deepStrictEqual(found, {'berlin': true, 'ANN berlin': true, 'a-7': true, 'b.7': true, 'a.7': false, '12.5': true, '6b2f7841': true, 'city': false, 'null': false, '(x': false, '$': false, 'berlin oslo': false, '6d216dd0-d1cf-4376-b8c4-e5f69308c445': true, '6d216dd0': false, 'bSFt0NHPQ3a4': false});

    let deep = 'here';
    for (let i = 0; i < 9; ++i) {
        deep = {deep};
    }
    const filter = JSON.parse(await filter_of_words(['here'], 'orders', {engine: 'mongodb'}));
    assert.deepStrictEqual([value_of(filter.$expr, {$ROOT: {deep}}), value_of(filter.$expr, {$ROOT: {a: {deep}}})], [true, false]);
});

// What MongoDB makes of the few operators the expression is written with
function value_of(expression, vars)
{
    if ((expression === false) || (expression.$binary !== undefined)) {
        return expression;
    }
    if (typeof expression === 'string') {
        if (expression.startsWith('$$') === false) {
            return expression;
        }
        const [name, ...path] = expression.slice(2).split('.');
        return path.reduce((out, v) => out[v], (name === 'ROOT') ? vars.$ROOT : vars[name]);
    }
    const [[operator, v]] = Object.entries(expression);
    if (operator === '$and') {
        return v.every(vv => value_of(vv, vars));
    }
    if (operator === '$cond') {
        return value_of(value_of(v[0], vars) ? v[1] : v[2], vars);
    }
    if (operator === '$eq') {
        return JSON.stringify(value_of(v[0], vars)) === JSON.stringify(value_of(v[1], vars));
    }
    if (operator === '$in') {
        return v[1].includes(value_of(v[0], vars));
    }
    if (operator === '$isArray') {
        return Array.isArray(value_of(v, vars));
    }
    if (operator === '$type') {
        const value = value_of(v, vars);
        if ((value === null) || (typeof value !== 'object') || (value.$oid !== undefined)) {
            return 'one value';
        }
        if (value.$binary !== undefined) {
            return 'binData';
        }
        return Array.isArray(value) ? 'array' : 'object';
    }
    if (operator === '$objectToArray') {
        return Object.entries(value_of(v, vars)).map(vv => ({k: vv[0], v: vv[1]}));
    }
    if (operator === '$map') {
        return value_of(v.input, vars).map(vv => value_of(v.in, Object.assign({}, vars, {[v.as || 'this']: vv})));
    }
    if (operator === '$anyElementTrue') {
        return value_of(v, vars).some(Boolean);
    }
    if (operator === '$regexMatch') {
        return new RegExp(v.regex, v.options).test(value_of(v.input, vars));
    }
    if (operator === '$convert') {
        const value = value_of(v.input, vars);
        assert.strictEqual((value === null) ? undefined : value.$binary, undefined, 'MongoDB 8 refuses to read binary data as text, whatever onError says');
        return (value === null) ? v.onNull : String((value.$oid === undefined) ? value : value.$oid);
    }
    throw new Error(`no ${operator} here`);
}
