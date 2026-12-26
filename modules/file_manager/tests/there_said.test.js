const assert = require('assert');
const test = require('node:test');

test('one file that is there already is named, with what is known of it', async function () {
    const said = await there_said_load();
    assert.deepStrictEqual(said({files: 1, there: 1, newer: 1, same: 0, names: [file('report.txt')]}), {text: 'report.txt is there already, newer than the copy.', rest: '', over: 'Write over it'});
    assert.deepStrictEqual(said({files: 1, there: 1, newer: 0, same: 1, names: [file('report.txt')]}), {text: 'report.txt is there already, the same by size and date.', rest: '', over: 'Write over it'});
    assert.deepStrictEqual(said({files: 1, there: 1, newer: 0, same: 0, names: [file('report.txt')]}), {text: 'report.txt is there already.', rest: '', over: 'Write over it'});
});

test('of many files it says how many, how many of them are newer, and what the rest is', async function () {
    const said = await there_said_load();
    const names = [file('kit/a.txt'), file('kit/b.txt'), file('kit/c.txt')];
    assert.deepStrictEqual(said({files: 12, there: 3, newer: 1, same: 0, names}), {text: '3 of the 12 files are there already, 1 of them newer than the copy.', rest: 'Copy the other 9', over: 'Write over the 3 too'});
    assert.deepStrictEqual(said({files: 3, there: 3, newer: 3, same: 0, names}), {text: 'All 3 files are there already, all of them newer than the copy.', rest: '', over: 'Write over all 3'});
    assert.deepStrictEqual(said({files: 3, there: 3, newer: 0, same: 3, names}), {text: 'All 3 files are there already, the same by size and date.', rest: '', over: 'Write over all 3'});
    assert.deepStrictEqual(said({files: 4, there: 3, newer: 0, same: 2, names}), {text: '3 of the 4 files are there already, 2 of them the same by size and date.', rest: 'Copy the other one', over: 'Write over the 3 too'});
    assert.deepStrictEqual(said({files: 12, there: 1, newer: 0, same: 0, names: names.slice(0, 1)}), {text: 'kit/a.txt is there already.', rest: 'Copy the other 11', over: 'Write over it too'});
    assert.deepStrictEqual(said({files: 275284, there: 1200, newer: 0, same: 0, names}).text, '1,200 of the 275,284 files are there already.');
});

test('with a folder among them that is new there, whose files are not counted, the rest is the rest', async function () {
    const said = await there_said_load();
    assert.deepStrictEqual(said({files: null, there: 2, newer: 0, same: 0, names: [file('a.txt'), file('b.txt')]}), {text: '2 of the files are there already.', rest: 'Copy the rest', over: 'Write over the 2 too'});
    assert.deepStrictEqual(said({files: null, there: 1, newer: 1, same: 0, names: [file('a.txt')]}), {text: 'a.txt is there already, newer than the copy.', rest: 'Copy the rest', over: 'Write over it too'});
});

test('what cannot be written over is not offered to be: a folder where the file would go, a file where the folder would', async function () {
    const said = await there_said_load();
    assert.deepStrictEqual(said({files: 1, there: 1, newer: 0, same: 0, names: [{path: 'plan', kind: 'dir', size: null, mtime_ms: null, from: {size: 6, mtime_ms: 0}}]}), {text: 'plan is there already, and it is a folder: a file cannot take its place.', rest: '', over: ''});
    assert.deepStrictEqual(said({files: 1, there: 1, newer: 0, same: 0, names: [{path: 'kit', kind: 'file', size: 16, mtime_ms: 0, from: null}]}), {text: 'kit is there already, and it is a file: a folder cannot take its place.', rest: '', over: ''});
});

test('a folder that is there and could not be read is said, and nothing is called the rest', async function () {
    const said = await there_said_load();
    assert.deepStrictEqual(said({files: 40, there: 0, newer: 0, same: 0, names: [], unsure: ['photos']}), {text: 'photos is there already, and which of its files are could not be read.', rest: '', over: 'Write over what is there'});
    assert.deepStrictEqual(said({files: 40, there: 2, newer: 0, same: 0, names: [file('a.txt'), file('b.txt')], unsure: ['photos', 'films']}), {text: '2 of the 40 files are there already. photos and 1 more folder are there too, and which of their files are could not be read.', rest: '', over: 'Write over what is there'});
});

function file(path)
{
    return {path, kind: 'file', size: 1, mtime_ms: 0, from: {size: 1, mtime_ms: 0}};
}

async function there_said_load()
{
    return (await import('../ui/there_said.js')).default;
}
