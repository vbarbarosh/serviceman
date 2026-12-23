const assert = require('assert');
const component_drive = require('../component_drive');
const path = require('path');
const story_rig = require('./story_rig');
const {describe, it} = require('node:test');

const PUBLIC = path.join(__dirname, '..', '..', 'src', 'main', 'public');

// See book_beside_a_section_opens_its_topic_in_documentation.md.
describe('Book beside a section opens its topic in Documentation | stories', function () {

    it('answers the topic of Tokens and every other one, and all they show and lead to', async function (t) {
        const categories = (await import(path.join(PUBLIC, 'categories.js'))).default;
        const doc_link = (await import(path.join(PUBLIC, 'doc_link.js'))).default;
        const rig = await story_rig(t, {
            listen: {host: '127.0.0.1', port: 0},
            control: {host: 'serviceman.localhost', port: 0},
            services: [],
        });

        // The book, where the head of Tokens has it
        const book = component_drive(doc_link, {topic: 'tokens'});
        assert.strictEqual(book.href, '/docs/tokens');
        assert.match((await rig.call('GET', book.href)).body, /<title>serviceman<\/title>/, 'its address is a page, a reload of it too');
        const topic = await rig.call('GET', `/api/v1${book.href}`);
        assert.strictEqual(topic.status, 200);
        assert.strictEqual(topic.body.name, 'Tokens');
        assert.deepStrictEqual(topic.body.parts.map(v => v.name), ['How it works', 'Make one', 'Good to know', 'Read more']);
        assert.match(topic.body.html, /Press <strong>New token<\/strong>/, 'the first step to make one');

        // Every section's, and the longer docs, from this serviceman alone
        const {groups} = (await rig.call('GET', '/api/v1/docs')).body;
        const addresses = categories.filter(v => (v.key !== 'docs')).map(v => v.key).concat(groups.flatMap(v => v.docs).map(v => v.at));
        assert.ok(addresses.length > 40, `${addresses.length} docs`);
        const led_to = new Set();
        for (const at of addresses) {
            const doc = await rig.call('GET', `/api/v1/docs/${at}`);
            assert.strictEqual(doc.status, 200, at);
            assert.doesNotMatch(doc.body.html, / src="|<script|<link|url\((?!#)/, `${at}: nothing in it is fetched from anywhere`);
            for (const [, address] of doc.body.html.matchAll(/ href="(\/[^"#]*)/g)) {
                led_to.add(address);
            }
        }
        assert.ok(led_to.has('/docs/secrets') && led_to.has('/docs/reference/remotes'), [...led_to].join(' '));
        for (const address of led_to) {
            assert.strictEqual((await rig.call('GET', address)).status, 200, address);
        }
    });

    it('says there is none at an address that is no doc, and reads no file by it', async function (t) {
        const rig = await story_rig(t, {
            listen: {host: '127.0.0.1', port: 0},
            control: {host: 'serviceman.localhost', port: 0},
            services: [],
        });
        for (const at of ['nothing', 'reference/nothing', '..%2Fpackage.json', 'reference%2F..%2F..%2Fpackage.json', '%2Fetc%2Fpasswd']) {
            const answer = await rig.call('GET', `/api/v1/docs/${at}`);
            assert.deepStrictEqual([answer.status, answer.body], [404, {error: `no doc is at ${decodeURIComponent(at)}`}]);
        }
    });

});
