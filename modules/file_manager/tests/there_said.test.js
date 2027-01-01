const assert = require('assert');
const test = require('node:test');

test('one file that is there already is named, with what is known of it', async function () {
    const said = await there_said_load();
    assert.deepStrictEqual(said({files: 1, there: 1, newer: 1, same: 0, names: [file('report.txt')]}), {text: 'report.txt exists, newer', rest: '', over: 'Overwrite'});
    assert.deepStrictEqual(said({files: 1, there: 1, newer: 0, same: 1, names: [file('report.txt')]}), {text: 'report.txt exists, same', rest: '', over: 'Overwrite'});
    assert.deepStrictEqual(said({files: 1, there: 1, newer: 0, same: 0, names: [file('report.txt')]}), {text: 'report.txt exists', rest: '', over: 'Overwrite'});
});

test('of many files it says how many, and how many of them are newer', async function () {
    const said = await there_said_load();
    const names = [file('kit/a.txt'), file('kit/b.txt'), file('kit/c.txt')];
    assert.deepStrictEqual(said({files: 12, there: 3, newer: 1, same: 0, names}), {text: '3 of 12 files exist, 1 newer', rest: 'Skip existing', over: 'Overwrite'});
    assert.deepStrictEqual(said({files: 3, there: 3, newer: 3, same: 0, names}), {text: 'All 3 files exist, all newer', rest: '', over: 'Overwrite'});
    assert.deepStrictEqual(said({files: 3, there: 3, newer: 0, same: 3, names}), {text: 'All 3 files exist, all same', rest: '', over: 'Overwrite'});
    assert.deepStrictEqual(said({files: 4, there: 3, newer: 0, same: 2, names}), {text: '3 of 4 files exist, 2 same', rest: 'Skip existing', over: 'Overwrite'});
    assert.deepStrictEqual(said({files: 12, there: 1, newer: 0, same: 0, names: names.slice(0, 1)}), {text: 'kit/a.txt exists', rest: 'Skip existing', over: 'Overwrite'});
    assert.deepStrictEqual(said({files: 275284, there: 1200, newer: 0, same: 0, names}).text, '1,200 of 275,284 files exist');
});

test('with a folder among them that is new there, whose files are not counted, only those that are there are counted', async function () {
    const said = await there_said_load();
    assert.deepStrictEqual(said({files: null, there: 2, newer: 0, same: 0, names: [file('a.txt'), file('b.txt')]}), {text: '2 files exist', rest: 'Skip existing', over: 'Overwrite'});
    assert.deepStrictEqual(said({files: null, there: 1, newer: 1, same: 0, names: [file('a.txt')]}), {text: 'a.txt exists, newer', rest: 'Skip existing', over: 'Overwrite'});
});

test('what cannot be written over is not offered to be: a folder where the file would go, a file where the folder would', async function () {
    const said = await there_said_load();
    assert.deepStrictEqual(said({files: 1, there: 1, newer: 0, same: 0, names: [{path: 'plan', kind: 'dir', size: null, mtime_ms: null, from: {size: 6, mtime_ms: 0}}]}), {text: 'plan exists and is a folder', rest: '', over: ''});
    assert.deepStrictEqual(said({files: 1, there: 1, newer: 0, same: 0, names: [{path: 'kit', kind: 'file', size: 16, mtime_ms: 0, from: null}]}), {text: 'kit exists and is a file', rest: '', over: ''});
});

test('a folder that is there and could not be read is said, and skipping what is there is not offered', async function () {
    const said = await there_said_load();
    assert.deepStrictEqual(said({files: 40, there: 0, newer: 0, same: 0, names: [], unsure: ['photos']}), {text: 'photos exists, contents unknown', rest: '', over: 'Overwrite'});
    assert.deepStrictEqual(said({files: 40, there: 2, newer: 0, same: 0, names: [file('a.txt'), file('b.txt')], unsure: ['photos', 'films']}), {text: '2 of 40 files exist; photos and 1 more exist, contents unknown', rest: '', over: 'Overwrite'});
});

function file(path)
{
    return {path, kind: 'file', size: 1, mtime_ms: 0, from: {size: 1, mtime_ms: 0}};
}

async function there_said_load()
{
    return (await import('../ui/there_said.js')).default;
}
