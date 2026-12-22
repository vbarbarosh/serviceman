const assert = require('assert');
const test = require('node:test');
const ui_import = require('./ui_import');

// A row's page is at its key, for a person to read and for a reload to find it by: each column
// with its value, a text quoted only where it would be read as something else without
test('a key is written for a person to read, and quoted only where it has to be', async function () {
    const sql_step_of = await ui_import('sql_step_of.js');
    const written = [
        [{id: 9}, 'id=9'],
        [{order_id: 1, line_no: 2}, 'order_id=1,line_no=2'],
        [{email: 'ann@example.com'}, 'email=ann@example.com'],
        [{key: 'a b'}, 'key=a b'],
        [{key: 'ключ'}, 'key=ключ'],
        [{at: '2026-11-01T11:00:00+00:00'}, 'at=2026-11-01T11:00:00+00:00'],
        [{code: '7'}, 'code="7"'],
        [{code: '007'}, 'code=007'],
        [{flag: 'true'}, 'flag="true"'],
        [{key: ''}, 'key=""'],
        [{key: 'a,b'}, 'key="a,b"'],
        [{key: 'a=b'}, 'key=a=b'],
        [{key: '"q"'}, 'key="\\"q\\""'],
        [{key: 'two\nlines'}, 'key="two\\nlines"'],
        [{key: ' at an end '}, 'key=" at an end "'],
        [{'a=b': 1}, '"a=b"=1'],
        [{id: {$numberLong: '9007199254740993'}}, 'id=9007199254740993'],
        [{price: {$numberDecimal: '2.50'}}, 'price=2.50'],
    ];
    assert.deepStrictEqual(written.map(v => sql_step_of(v[0])), written.map(v => v[1]));
});

// The step is all a reload has: whatever a key holds, the same key comes out of it, each value of
// its own type, a number with all its digits
test('a key is read back from its step as it was, whatever is in it', async function () {
    const sql_key_from_step = await ui_import('sql_key_from_step.js');
    const sql_step_of = await ui_import('sql_step_of.js');
    const texts = ['7', '-0', '1e5', '0x7', 'null', 'true', '', ' ', '.', '..', 'new', 'edit', 'row-7', '100%', '?a=1&b=2#c', '/etc/hosts', '\\', '\t', '"', '😀', '__proto__'];
    const values = texts.concat([0, -5, 0.1, 1e21, true, false, {$numberLong: '-9007199254740993'}, {$numberDecimal: '0.10'}]);
    for (const value of values) {
        assert.deepStrictEqual(sql_key_from_step(sql_step_of({key: value})), {key: value}, JSON.stringify(value));
        assert.deepStrictEqual(sql_key_from_step(sql_step_of({a: 1, key: value, b: 'x'})), {a: 1, key: value, b: 'x'}, JSON.stringify(value));
    }
    for (const name of ['Order ID', 'a,b', '', '"', '7', 'ключ', '__proto__']) {
        const key = Object.fromEntries([[name, 7]]);
        assert.deepStrictEqual(Object.entries(sql_key_from_step(sql_step_of(key))), [[name, 7]], name);
    }
});

test('a value no address can hold has no step', async function () {
    const sql_step_of = await ui_import('sql_step_of.js');
    assert.deepStrictEqual([{}, {id: null}, {id: [1, 2]}, {id: {a: 1}}, {a: 1, id: null}].map(v => sql_step_of(v)), [null, null, null, null, null]);
});

// An address made by hand, or cut on its way, names no row
test('a step that is no key is none', async function () {
    const sql_key_from_step = await ui_import('sql_key_from_step.js');
    const steps = ['', 'id', 'row-7', 'id=', '=7', 'id=7,', ',id=7', 'id=7,,b=1', 'id="7', 'id="7"x', 'id="\\x"'];
    assert.deepStrictEqual(steps.map(v => sql_key_from_step(v)), steps.map(() => null));
});
