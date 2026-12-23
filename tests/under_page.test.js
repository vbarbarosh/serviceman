const assert = require('assert');
const component_live = require('../modules/data_browser/tests/component_live');
const path = require('path');
const test = require('node:test');
const {createSSRApp, nextTick} = require('vue');
const {renderToString} = require('vue/server-renderer');

const PUBLIC = path.join(__dirname, '..', 'src', 'main', 'public');
const TROUBLE = 'postgresql-1 is coming up';

test.beforeEach(async function () {
    const page_under = await page_under_of();
    page_under.names = {};
    page_under.back_to([]);
    page_under.trouble = '';
});

// A click opens it: it is drawn in the list's place, called by its name in the crumbs, and what
// holds it is told, to begin it anew. Back leads out, and nothing of it is left
test('a page under a list opens at its address, and goes with it', async function (t) {
    const page_under = await page_under_of();
    const page = await page_live(t, {at: ['give'], name: 'Give it to an app'});
    assert.deepStrictEqual([page.vm.holds, page.emitted], [false, []]);
    page_under.open(['give'], 'Give it to an app');
    await nextTick();
    assert.deepStrictEqual([page.vm.holds, page.emitted, page_under.name_of(['give'])], [true, [['open']], 'Give it to an app']);
    page_under.back_to([]);
    await nextTick();
    assert.deepStrictEqual([page.vm.holds, page_under.name_of(['give'])], [false, '']);
});

// A link to what cannot be shown now says why in its place, and opens by itself once it can be
test('a page that cannot be shown now says why, and opens once it can', async function (t) {
    const page_under = await page_under_of();
    page_under.back_to(['give']);
    const page = await page_live(t, {at: ['give'], name: 'Give it to an app', trouble: TROUBLE});
    assert.deepStrictEqual([page.vm.holds, page_under.trouble, page_under.lost, page.emitted], [false, TROUBLE, false, []]);
    assert.strictEqual(page_under.name_of(['give']), 'Give it to an app', 'the crumbs know what it is all the same');
    page.props.trouble = '';
    await nextTick();
    assert.deepStrictEqual([page.vm.holds, page_under.trouble, page.emitted], [true, '', [['open']]]);
});

test('a page of a thing that went says so, and only at its own address', async function (t) {
    const page_under = await page_under_of();
    const page = await page_live(t, {at: ['restart', 'vps1'], name: 'Restart vps1', lost: true});
    assert.strictEqual(page_under.lost, false, 'nobody asked for it');
    page_under.back_to(['restart', 'vps1']);
    assert.strictEqual(page_under.lost, true);
    page_under.back_to(['machines', 'vps1']);
    assert.strictEqual(page_under.lost, false);
    page_under.back_to(['restart', 'vps1']);
    page.props.lost = false;
    await nextTick();
    assert.deepStrictEqual([page_under.lost, page.vm.holds], [false, true], 'it is there again');
});

// Red is for what went wrong: that there is nothing to show there is said plainly, in the words
// of what it would be, or in the room's own
test('a page with nothing to show says so plainly, and in red what went wrong', async function (t) {
    const page_under = await page_under_of();
    page_under.back_to(['run']);
    await page_live(t, {at: ['run'], name: 'Run', lost: true, trouble: 'Nothing is under way here now.'});
    assert.match(await room_drawn(page_under), /<p class="">Nothing is under way here now\.<\/p>.*Back to Docker/s);
    page_under.back_to([]);
    page_under.back_to(['gone']);
    page_under.lost = true;
    assert.match(await room_drawn(page_under), /<p>It is not in Docker any more, or never was\.<\/p>/);
    page_under.back_to(['give']);
    await page_live(t, {at: ['give'], name: 'Give it to an app', trouble: 'the databases could not be read: 500'});
    assert.match(await room_drawn(page_under), /<p class="bad">the databases could not be read: 500<\/p>/);
});

// Its word is taken back as the address moves on, before the next page says its own
test('what one page says is not left for the next', async function (t) {
    const page_under = await page_under_of();
    page_under.back_to(['give']);
    await page_live(t, {at: ['give'], name: 'Give it to an app', trouble: TROUBLE});
    page_under.back_to(['run']);
    assert.strictEqual(page_under.trouble, '');
    page_under.trouble = 'vps1 is offline';
    await nextTick();
    assert.strictEqual(page_under.trouble, 'vps1 is offline');

    // Its whole pane left with it open
    page_under.trouble = '';
    page_under.back_to(['give']);
    const page = await page_live(t, {at: ['give'], name: 'Give it to an app', trouble: TROUBLE});
    assert.strictEqual(page_under.trouble, TROUBLE);
    page.close();
    assert.deepStrictEqual([page_under.trouble, page_under.name_of(['give'])], ['', '']);
});

// Where the list would be, as the page draws it
async function room_drawn(page_under)
{
    const under_room = (await import(path.join(PUBLIC, 'under_room.js'))).default;
    return renderToString(createSSRApp(under_room, {shown: true, lost: page_under.lost, trouble: page_under.trouble, list: 'Docker'}));
}

async function page_under_of()
{
    return (await import(path.join(PUBLIC, 'page_under.js'))).default;
}

async function page_live(t, props)
{
    const page = component_live((await import(path.join(PUBLIC, 'under_page.js'))).default, props);
    t.after(page.close);
    return page;
}
