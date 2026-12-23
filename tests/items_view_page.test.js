const assert = require('assert');
const component_drive = require('./component_drive');
const path = require('path');
const test = require('node:test');

const PUBLIC = path.join(__dirname, '..', 'src', 'main', 'public');
const KIND = {key: 'device', find: 'a disk', search: ['device'], columns: [{key: 'device', label: 'Device'}, {key: 'size', label: 'Size', as: 'bytes'}]};
const DISKS = [{device: '/dev/sda1', size: 1}, {device: '/dev/mapper/vg-root', size: 2}];

test.beforeEach(async function () {
    const page_under = (await import(path.join(PUBLIC, 'page_under.js'))).default;
    page_under.names = {};
    page_under.back_to([]);
});

// /remotes/vps1/disks/sda1: a module's own word for a thing, with none of the signs that end a
// step of an address; two things with the same word keep their keys, so each opens its own page
test('a thing of a machine is in the address by its module\'s word, or by its key where two share it', async function () {
    const page_under = (await import(path.join(PUBLIC, 'page_under.js'))).default;
    function step(item) {
        return item.device.split('/').pop();
    }
    const list = await list_drive({items: DISKS, step});
    assert.deepStrictEqual(list.rows.map(v => list.row_key(v)), ['sda1', 'vg-root']);
    list.item_open(DISKS[1]);
    assert.deepStrictEqual([page_under.at, page_under.name_of(['vg-root'])], [['vg-root'], '/dev/mapper/vg-root']);

    const twice = await list_drive({items: DISKS.concat([{device: '/srv/sda1', size: 3}]), step});
    assert.deepStrictEqual(twice.rows.map(v => twice.row_key(v)), ['/dev/sda1', 'vg-root', '/srv/sda1']);
    const bare = await list_drive({items: DISKS});
    assert.deepStrictEqual(bare.rows.map(v => bare.row_key(v)), ['/dev/sda1', '/dev/mapper/vg-root'], 'a module with no word of its own');
});

// A letter typed in the find box, or a chip, leaves some of the rows; the page open is of any
test('the page of a thing is looked for among all of them, and only while one is open', async function () {
    const page_under = (await import(path.join(PUBLIC, 'page_under.js'))).default;
    const list = await list_drive({items: DISKS, filter: () => false});
    assert.strictEqual(list.rows_all, null);
    page_under.back_to(['sda1']);
    assert.deepStrictEqual(list.rows.length, 0);
    assert.deepStrictEqual(list.rows_all.map(v => v.item), DISKS);
});

// Read for the first time, or not read at all: no thing is called gone yet
test('a list still being read knows nothing of what is gone', async function () {
    const list = await list_drive({items: []});
    assert.strictEqual(list.known_now, true);
    list.known = false;
    assert.strictEqual(list.known_now, false, 'a module that has not read its items yet');
    list.known = true;
    list.empty_busy = true;
    assert.strictEqual(list.known_now, false);
    list.empty_busy = false;
    list.read_once = false;
    assert.strictEqual(list.known_now, false);
});

test('a group\'s row heads its things and opens nothing', async function () {
    const list = await list_drive({items: DISKS, opens: v => (v.size > 1)});
    assert.deepStrictEqual(list.rows.map(v => list.row_opens(v)), [false, true], 'a thing the module has no page for');
    const project = {group: 'a project', item: {items: DISKS}, key: 'a project'};
    assert.strictEqual(list.row_opens(project), false);
    assert.strictEqual(list.row_name(project), 'a project', 'what its ⋯ says it is of');
});

async function list_drive(props)
{
    const items_view = (await import(path.join(PUBLIC, 'items_view.js'))).default;
    const list = component_drive(items_view, Object.assign({module: 'disks'}, props));
    return Object.assign(list, {kind_now: KIND, read_once: true, $slots: {}});
}
