const assert = require('assert');
const component_drive = require('../../../tests/component_drive.js');
const node_module = require('module');
const path = require('path');
const test = require('node:test');
const url = require('url');

// The tree imports the page's shared files from its own base, '../../format_bytes.js', which a
// browser reads at the page's root: here, from serviceman's page
const PUBLIC = path.join(__dirname, '..', '..', '..', 'src', 'main', 'public');
const UI = url.pathToFileURL(path.join(__dirname, '..', 'ui')).href;
node_module.registerHooks({
    resolve: function (specifier, context, next) {
        if (specifier.startsWith('../../') && (context.parentURL !== undefined) && context.parentURL.startsWith(UI)) {
            return next(url.pathToFileURL(path.join(PUBLIC, specifier.slice('../../'.length))).href, context);
        }
        return next(specifier, context);
    },
});

const GB = 1024**3;

// It ended at "files here 2.5GB", with no name, and no way to them
test('a folder opened shows its biggest files by name among its folders, the small ones as one row', async function (t) {
    const {rows} = await tree_open(t, {
        '/': answer_of('/', {folders: [['media', 6*GB]], files: 2*GB, named: [['swap.img', 2*GB]]}),
        '/media': answer_of('/media', {folders: [['photos', 2*GB]], files: 4*GB, named: [['talk-1.mkv', 3*GB], ['talk-2.mkv', GB]], rest: {count: 214, size: 4096}}),
    }, ['/media']);
    assert.deepStrictEqual(rows(), [
        '> media 6.0GB',
        '  talk-1.mkv 3.0GB',
        '  > photos 2.0GB',
        '  talk-2.mkv 1.0GB',
        '  214 smaller files 4.0KB',
        'swap.img 2.0GB',
    ]);
});

test('a folder where no file stands out, an empty one, and one whose files are not known', async function (t) {
    const {rows} = await tree_open(t, {
        '/': answer_of('/', {folders: [['photos', GB], ['one', 8192], ['bare', 4096], ['old', 4096]]}),
        '/photos': answer_of('/photos', {files: GB, rest: {count: 10000, size: GB}}),
        '/one': answer_of('/one', {files: 8192, rest: {count: 1, size: 4096}}),
        '/bare': answer_of('/bare', {files: 4096}),
        // An agent from before names none
        '/old': {path: '/old', total: 4096, files: 4096, folders: [], unread: []},
    }, ['/photos', '/one', '/bare', '/old']);
    assert.deepStrictEqual(rows(), [
        '> photos 1.0GB',
        '  10,000 files here 1.0GB',
        '> one 8.0KB',
        '  1 file here 4.0KB',
        '> bare 4.0KB',
        '  nothing in it',
        '> old 4.0KB',
        '  files here 4.0KB',
    ]);
});

// The count is an hour old at most, and what it counted may be deleted by then
test('what was counted and is there no more is said, a file\'s room and a whole folder', async function (t) {
    const {rows} = await tree_open(t, {
        '/': answer_of('/', {folders: [['media', 4*GB], ['tmp', GB]]}),
        '/media': answer_of('/media', {files: 4*GB, named: [['talk-2.mkv', GB]], gone_size: 3*GB}),
        '/tmp': Object.assign(answer_of('/tmp', {files: GB}), {gone: true, files_named: null, files_rest: null}),
    }, ['/media', '/tmp']);
    assert.deepStrictEqual(rows(), [
        '> media 4.0GB',
        '  gone since the count 3.0GB',
        '  talk-2.mkv 1.0GB',
        '> tmp 1.0GB',
        '  gone since the count',
    ]);
});

test('a file of several names says so, for its room is in the count once', async function (t) {
    const {tree} = await tree_open(t, {'/': answer_of('/', {files: GB, named: [['disk.img', GB, 7]]})}, []);
    assert.deepStrictEqual(tree.rows.map(v => v.note), ['one of 7 names of the same file']);
});

test('every row that Files can show leads there, a file by a click on its row too', async function (t) {
    const {tree} = await tree_open(t, {
        '/': answer_of('/', {folders: [['docker', 4*GB], ['media', 3*GB]], files: 2*GB, named: [['swap.img', 2*GB]], rest: {count: 2, size: 4096}, locked: ['/docker']}),
        '/docker': answer_of('/docker', {files: 4*GB, named: [['web-json.log', 4*GB]], locked: ['/docker']}),
    }, ['/docker'], {files_at: v => `/files?path=${v}`});
    assert.deepStrictEqual(tree.rows.map(v => [v.name, v.at]), [
        ['docker', ''],
        ['web-json.log', ''],
        ['media', '/files?path=/media'],
        ['swap.img', '/files?path=/swap.img'],
        ['2 smaller files', ''],
    ]);
    assert.strictEqual(tree.rows[1].tip, '/docker/web-json.log, which only root may open: Files cannot');
    tree.row_click(tree.rows[3]);
    assert.deepStrictEqual(tree.emitted.splice(0), [['folder', '/swap.img']]);
    tree.row_click(tree.rows[1]);
    assert.deepStrictEqual(tree.emitted, [], 'nothing to go to');

    const alone = await tree_open(t, {'/': answer_of('/', {folders: [['media', 3*GB]]})}, []);
    assert.deepStrictEqual(alone.tree.rows.map(v => v.at), [''], 'a host with no Files of its own');
});

// Back from Files, the tree was closed again: the way down to the folder was to be walked anew
test('the folders open are the host\'s to keep, and open again are read anew', async function (t) {
    const answers = {
        '/': answer_of('/', {folders: [['media', 3*GB], ['var', GB]]}),
        '/media': answer_of('/media', {files: 3*GB, named: [['talk-1.mkv', 3*GB]]}),
    };
    const {tree, asked} = await tree_open(t, answers, []);
    tree.row_click(tree.rows[0]);
    assert.deepStrictEqual(tree.emitted.splice(0), [['opened', ['/media']]]);
    await settled();
    assert.deepStrictEqual(asked, ['/', '/media']);
    tree.row_click(tree.rows[0]);
    assert.deepStrictEqual(tree.emitted, [['opened', []]]);

    const again = await tree_open(t, answers, ['/media']);
    assert.deepStrictEqual(again.asked, ['/', '/media'], 'the disk first: a folder is answered from its count');
    assert.deepStrictEqual(again.rows(), ['> media 3.0GB', '  talk-1.mkv 3.0GB', '> var 1.0GB']);
});

// After a big file was deleted and the disk counted again, what the disk uses stood as it was
// read before, and the file's room was said to be "In no folder counted"
test('counted again, the disk itself is read again too', async function (t) {
    const {tree, asked} = await tree_open(t, {'/': answer_of('/', {folders: [['media', 3*GB]]})}, []);
    asked.length = 0;
    await tree.count_again();
    assert.deepStrictEqual([asked, tree.emitted], [['/'], [['again']]]);
});

// What a machine answers for one folder: folders and named files as [name, size, links]
function answer_of(folder, {folders = [], files = 0, named = [], rest = {count: 0, size: 0}, gone_size = 0, locked = []} = {})
{
    const at = (folder === '/') ? '/' : `${folder}/`;
    return {
        path: folder,
        total: files + folders.reduce((sum, v) => sum + v[1], 0),
        files,
        folders: folders.map(v => ({path: `${at}${v[0]}`, size: v[1]})),
        unread: [],
        locked,
        rooted: true,
        took_ms: 1000,
        age_ms: 0,
        parts: [],
        deleted: null,
        extras: null,
        files_named: named.map(v => ({name: v[0], size: v[1], links: v[2] || 1})),
        files_rest: rest,
        files_gone: gone_size,
        gone: false,
    };
}

// The tree of a disk mounted at / whose folders hold all it uses, on a machine that gives
// `answers` by folder, with `opened` open in it: tree, the folders asked of the machine, and rows, each as it reads
async function tree_open(t, answers, opened, props)
{
    const {default: disk_usage} = await import('../ui/disk_usage.js');
    const fetch_before = globalThis.fetch;
    const asked = [];
    globalThis.fetch = async function (address) {
        const at = new URL(address, 'http://page');
        if (at.pathname.endsWith('/progress')) {
            return {ok: false, status: 404};
        }
        asked.push(at.searchParams.get('path'));
        return {ok: true, status: 200, json: async () => answers[at.searchParams.get('path')]};
    };
    const tree = component_drive(disk_usage, Object.assign({base: '/b', disk: {mounts: ['/'], used: answers['/'].total, total: 100*GB}, opened}, props));
    t.after(function () {
        tree.ticking_stop();
        globalThis.fetch = fetch_before;
    });
    disk_usage.watch.root.handler.call(tree);
    await settled();
    tree.ticking_stop();
    return {
        tree,
        asked,
        rows: function () {
            return tree.rows.map(v => `${'  '.repeat(v.depth)}${v.folder ? '> ' : ''}${v.name}${(v.size === null) ? '' : ` ${tree.format_bytes(v.size)}`}`);
        },
    };
}

async function settled()
{
    for (let i = 0; i < 5; ++i) {
        await new Promise(v => setImmediate(v));
    }
}
