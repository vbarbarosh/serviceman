const assert = require('assert');
const test = require('node:test');

const MONDAY = Date.parse('2026-10-12T09:00:00Z');
const FRIDAY = Date.parse('2026-10-16T14:30:00Z');

test('of files dropped into a folder, the ones it holds already, the newer ones there first', async function () {
    const there_in = await there_in_load();
    const files = [picked('', 'a.txt', 4, MONDAY), picked('', 'b.txt', 4, FRIDAY), picked('', 'c.txt', 4, MONDAY), picked('', 'new.txt', 4, MONDAY)];
    const items = [listed('a.txt', 4, MONDAY + 500), listed('b.txt', 9, MONDAY), listed('c.txt', 9, FRIDAY), listed('other.txt', 1, MONDAY)];
    const said = there_in(files, items, {});
    assert.deepStrictEqual([said.files, said.there, said.newer, said.same, said.unsure], [4, 3, 1, 1, []]);
    assert.deepStrictEqual(said.names, [
        {path: 'c.txt', kind: 'file', size: 9, mtime_ms: FRIDAY, from: {size: 4, mtime_ms: MONDAY}, standing: 'newer'},
        {path: 'b.txt', kind: 'file', size: 9, mtime_ms: MONDAY, from: {size: 4, mtime_ms: FRIDAY}, standing: 'other'},
        {path: 'a.txt', kind: 'file', size: 4, mtime_ms: MONDAY + 500, from: {size: 4, mtime_ms: MONDAY}, standing: 'same'},
    ]);
    assert.deepStrictEqual(said.rest.map(v => v.file.name), ['new.txt']);
});

test('of a folder, by the tree of the one of its name there', async function () {
    const there_in = await there_in_load();
    const files = [picked('photos', 'a.jpg', 4, MONDAY), picked('photos/2024', 'b.jpg', 4, MONDAY), picked('photos/2024', 'c.jpg', 4, MONDAY), picked('films', 'd.mp4', 4, MONDAY)];
    const items = [{name: 'photos', kind: 'dir', size: null, mtime_ms: MONDAY}];
    const tree = [{type: 'dir', path: '2024', size: null, mtime_ms: MONDAY}, {type: 'file', path: '2024/b.jpg', size: 4, mtime_ms: MONDAY}, {type: 'link', path: '2024/c.jpg', size: null, mtime_ms: null}];
    const said = there_in(files, items, {photos: tree});
    assert.deepStrictEqual([said.files, said.there, said.newer, said.same], [4, 2, 0, 1]);
    assert.deepStrictEqual(said.names.map(v => [v.path, v.kind]), [['photos/2024/c.jpg', 'link'], ['photos/2024/b.jpg', 'file']]);
    assert.deepStrictEqual(said.rest.map(v => `${v.dir}/${v.file.name}`), ['photos/a.jpg', 'films/d.mp4']);
});

test('a folder there whose tree could not be read is said, not guessed about', async function () {
    const there_in = await there_in_load();
    const said = there_in([picked('photos', 'a.jpg', 4, MONDAY)], [{name: 'photos', kind: 'dir', size: null, mtime_ms: MONDAY}], {photos: null});
    assert.deepStrictEqual([said.there, said.unsure], [0, ['photos']]);
});

test('a file there under the name of a folder dropped stands in the way of all of it, and is named once', async function () {
    const there_in = await there_in_load();
    const said = there_in([picked('photos', 'a.jpg', 4, MONDAY), picked('photos/2024', 'b.jpg', 4, MONDAY)], [listed('photos', 3, MONDAY)], {});
    assert.deepStrictEqual([said.files, said.there, said.names], [1, 1, [{path: 'photos', kind: 'file', size: 3, mtime_ms: MONDAY, from: null, standing: 'other'}]]);
    assert.deepStrictEqual(said.rest, []);
});

test('of thousands the first fifty are named', async function () {
    const there_in = await there_in_load();
    const files = Array.from({length: 300}, (v, i) => picked('', `${i}.txt`, 4, MONDAY));
    const said = there_in(files, files.map(v => listed(v.file.name, 4, MONDAY)), {});
    assert.deepStrictEqual([said.there, said.same, said.names.length], [300, 300, 50]);
});

function picked(dir, name, size, lastModified)
{
    return {dir, file: {name, size, lastModified}};
}

function listed(name, size, mtime_ms)
{
    return {name, kind: 'file', size, mtime_ms};
}

async function there_in_load()
{
    return (await import('../ui/there_in.js')).default;
}
