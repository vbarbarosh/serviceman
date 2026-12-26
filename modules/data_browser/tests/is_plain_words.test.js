const assert = require('assert');
const test = require('node:test');
const ui_import = require('./ui_import');

const COLUMNS = ['id', 'First_name', 'city', 'active', 'price', 'tags'];

test('a word, a name, an e-mail or a date typed into a table\'s Find is words, whatever SQL would make of its signs', async function () {
    const is_plain_words = await ui_import('is_plain_words.js');
    const texts = ['berlin', ' berlin ', 'ann lee', 'o\'neil', 'ann@example.com', '+49 (30) 2655', '2025-06-01', '50%', 'AT&T', '42', 'true', 'rock and roll', 'not found', 'in progress', 'city', 'Salt Lake city', 'user@city', 'C:\\temp', '"berlin"', '{"a": 1}'];
    for (const text of texts) {
        assert.strictEqual(is_plain_words(text, COLUMNS, true), true, text);
    }
});

test('a condition stays one: it compares, or names a column beside a word or a sign of SQL\'s', async function () {
    const is_plain_words = await ui_import('is_plain_words.js');
    const texts = ['', '  ', 'city = \'Berlin\'', 'price>5', 'price <> 5', '1=1', 'NOT active', 'active AND tags', 'first_name LIKE \'A%\'', '"First_name" ILIKE \'a%\'', '`city` REGEXP \'^B\'', 'city ~ \'^B\'', 'price BETWEEN 1 AND 5', 'starts_with(city, \'B\')', 'id IN (1, 2)', 'tags ? \'red\'', '!active and price'];
    for (const text of texts) {
        assert.strictEqual(is_plain_words(text, COLUMNS, true), false, text);
    }

    // One with a name mistyped, or typed before the columns are read, is SQL's to refuse
    for (const text of ['citty = \'Berlin\'', 'citty LIKE \'B%\'', 'deleted IS NULL', 'deleted is not null', 'idd in (1, 2)']) {
        assert.strictEqual(is_plain_words(text, [], true), false, text);
    }
});

test('in a MongoDB\'s Find a document in braces is a filter, and anything else words', async function () {
    const is_plain_words = await ui_import('is_plain_words.js');
    const read = ['{status: \'active\'}', ' {}', '', 'berlin', 'a = b', 'ObjectId(\'6b08\')', '[1]'].map(v => is_plain_words(v, [], false));
    assert.deepStrictEqual(read, [false, false, false, true, true, true, true]);
});
