const assert = require('assert');
const test = require('node:test');
const text_mask = require('../src/helpers/text_mask');

test('every value kept for a program is *** in what it printed, wherever it stands', function () {
    assert.strictEqual(text_mask('GET https://example.com as perm:YWJj, again perm:YWJj', ['perm:YWJj', 'https://example.com']), 'GET *** as ***, again ***');
    assert.strictEqual(text_mask('nothing of theirs', ['perm:YWJj']), 'nothing of theirs');
    assert.strictEqual(text_mask('', ['perm:YWJj']), '');
    assert.strictEqual(text_mask('as it is', []), 'as it is');
});

test('a value that holds another is masked whole, and one that reads like a pattern is taken as it is', function () {
    assert.strictEqual(text_mask('at https://example.com/path', ['https://example.com', 'https://example.com/path']), 'at ***');
    assert.strictEqual(text_mask('a+b$& (c) and a+b', ['a+b$&', '(c) and']), '*** *** a+b');
});

test('a value shorter than four characters is left: it is in half of what a program prints', function () {
    assert.strictEqual(text_mask('mode on, port 80, key 1234', ['on', '80', '', '1234']), 'mode on, port 80, key ***');
});
