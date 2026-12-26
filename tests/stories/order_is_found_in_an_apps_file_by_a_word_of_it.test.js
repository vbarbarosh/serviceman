const assert = require('assert');
const crypto = require('crypto');
const node_sqlite_refusal_of = require('../../src/helpers/node_sqlite_refusal_of');
const path = require('path');
const story_rig = require('./story_rig');
const {describe, it} = require('node:test');

const BROWSER = path.join(__dirname, '..', '..', 'modules', 'data_browser', 'ui');
// Why this Node cannot read the file on the laptop, false when it can
const SKIPPED = node_sqlite_refusal_of(process.version) || false;

// See order_is_found_in_an_apps_file_by_a_word_of_it.md.
describe('Order is found in an app\'s file by a word of it | stories', function () {

    it('finds the orders by a word in any column, and still takes a condition', {skip: SKIPPED}, async function (t) {
        const is_plain_words = (await import(path.join(BROWSER, 'is_plain_words.js'))).default;
        const token = crypto.randomBytes(16).toString('hex');
        const rig = await story_rig(t, {
            listen: {host: '127.0.0.1', port: 0},
            control: {host: 'serviceman.localhost', port: 0},
            remotes: [{name: 'laptop', token}],
            services: [],
        });
        rig.machine_start({token});
        await rig.until(async () => (await rig.call('GET', '/api/v1/status')).body.remotes[0].phase === 'online', 'the laptop dials in');
        const file = path.join(rig.dir, 'shop.db');
        orders_make(file);

        // Files opens it as a database: its tables, and a page of orders, whose columns Find knows
        const base = `/api/v1/remotes/laptop/sqlite/${encodeURIComponent(file)}/browse`;
        const tables = await rig.call('GET', `${base}/collections`);
        assert.deepStrictEqual(tables.body.items.map(v => `${v.name} ${v.count}`), ['orders 5']);
        const opened = await rig.call('GET', `${base}/documents?collection=orders`);
        assert.deepStrictEqual(opened.body.columns, ['id', 'email', 'city', 'note', 'paid', 'receipt']);

        // What is typed into Find, asked as the page asks it
        async function find(text) {
            const query = new URLSearchParams({collection: 'orders', sort: 'id', [is_plain_words(text, opened.body.columns, true) ? 'words' : 'filter']: text});
            const answer = await rig.call('GET', `${base}/documents?${query}`);
            return (answer.status === 200) ? {found: answer.body.items.map(v => v.id), count: answer.body.count} : answer.body.error;
        }
        assert.deepStrictEqual(await find('berlin'), {found: [1, 3, 4], count: 3});
        assert.deepStrictEqual(await find('Berlin ann'), {found: [3], count: 1});
        assert.deepStrictEqual(await find('o\'neil'), {found: [2], count: 1});
        assert.deepStrictEqual(await find('100%'), {found: [5], count: 1});
        assert.deepStrictEqual(await find('madrid'), {found: [], count: 0});
        assert.deepStrictEqual(await find('city'), {found: [], count: 0}, 'the name of a column alone is a word too');

        assert.deepStrictEqual(await find('paid = 0 AND city = \'Berlin\''), {found: [3], count: 1});
        assert.deepStrictEqual(await find('NOT paid'), {found: [2, 3, 5], count: 3});
        assert.strictEqual(await find('citty = \'Berlin\''), 'no such column: citty');
    });
});

// The shop's orders, as its app wrote them
function orders_make(file)
{
    const {DatabaseSync} = require('node:sqlite');
    const db = new DatabaseSync(file);
    db.exec('CREATE TABLE orders (id INTEGER PRIMARY KEY, email TEXT, city TEXT, note TEXT, paid INTEGER, receipt BLOB)');
    const insert = db.prepare('INSERT INTO orders VALUES (?, ?, ?, ?, ?, ?)');
    for (const row of [
        [1, 'bob@example.com', 'East Berlin', null, 1, Buffer.from([0, 255])],
        [2, 'pat@example.com', 'Oslo', 'ring Mrs O\'Neil', 0, null],
        [3, 'ann.lee@example.com', 'Berlin', null, 0, null],
        [4, 'eva@example.com', 'Lisbon', 'forward to BERLIN after May', 1, null],
        [5, 'ivo@example.com', 'Rome', '100% cotton', 0, null],
    ]) {
        insert.run(...row);
    }
    db.close();
}
