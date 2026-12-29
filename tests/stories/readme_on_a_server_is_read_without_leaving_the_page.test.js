const assert = require('assert');
const crypto = require('crypto');
const dom_from_html = require('../../modules/file_manager/tests/dom_from_html');
const fs = require('fs');
const path = require('path');
const story_rig = require('./story_rig');
const {createSSRApp} = require('vue');
const {describe, it} = require('node:test');
const {renderToString} = require('vue/server-renderer');

// What a picture begins with, and here all there is of it
const PLAN = Buffer.from([0x89, 0x50, 0x4e, 0x47]);

// Where serviceman answers for a file of the VPS
const BASE = '/api/v1/remotes/vps1/fs/file';

// See readme_on_a_server_is_read_without_leaving_the_page.md.
describe('README on a server is read without leaving the page | stories', function () {

    it('draws the file with its picture and its links, and nothing of it runs', async function (t) {
        const token = crypto.randomBytes(16).toString('hex');
        const rig = await story_rig(t, {
            listen: {host: '127.0.0.1', port: 0},
            control: {host: 'serviceman.localhost', port: 0},
            remotes: [{name: 'vps1', token}],
            services: [],
        });
        rig.machine_start({token});
        await rig.until(async () => (await rig.call('GET', '/api/v1/status')).body.remotes[0].phase === 'online', 'vps1 dials in');

        // The shop as it was left to her
        const shop = path.join(rig.dir, 'srv', 'my shop');
        fs.mkdirSync(path.join(shop, 'docs'), {recursive: true});
        fs.writeFileSync(path.join(shop, 'docs', 'setup.md'), '# Setup\n');
        fs.writeFileSync(path.join(shop, 'docs', 'plan.png'), PLAN);
        fs.writeFileSync(path.join(shop, 'README.md'), '# The shop\n\n![the plan](docs/plan.png)\n\nHow to [set it up](docs/setup.md).\n\n![visits](https://example.com/count.svg)\n<script>alert(1)</script>\n');

        // The page: where Files finds the reader, and the library it reads with
        const page = await rig.call('GET', `/remotes/vps1/files?path=${encodeURIComponent(shop)}`);
        assert.strictEqual(page.status, 200);
        const [, library] = /"marked": "([^"]+)"/.exec(page.body);
        for (const file of [library, '/modules/file_manager/markdown_view.js']) {
            assert.strictEqual((await rig.call('GET', file)).status, 200, file);
        }

        // Pressed, its text is read from the VPS and drawn; the picture and the link lead to what
        // is there, and of the rest there are only words
        const read = await rig.call('GET', `${BASE}${path_of(path.join(shop, 'README.md'))}`);
        assert.strictEqual(read.status, 200);
        const html = await html_from_file(t, read.body, path.join(shop, 'README.md'));
        assert.match(html, /<h1>The shop<\/h1>/);
        const [, picture] = /<img [^>]*src="([^"]+)"/.exec(html);
        assert.strictEqual((await rig.call('GET', picture)).status, 200, picture);
        const [link, counter] = Array.from(html.matchAll(/<a [^>]*href="([^"]+)"/g), v => v[1]);
        assert.match((await rig.call('GET', link)).body, /^# Setup/);
        assert.deepStrictEqual([counter, html.match(/<img /g).length, html.includes('script')], ['https://example.com/count.svg', 1, false]);
    });
});

// The file as the page draws it, with a stand-in for the browser's reader of HTML
async function html_from_file(t, text, file)
{
    globalThis.DOMParser = function () {
        this.parseFromString = function (html) {
            return {body: dom_from_html(html)};
        };
    };
    t.after(() => delete globalThis.DOMParser);
    const view = (await import('../../modules/file_manager/ui/markdown_view.js')).default;
    const component = Object.assign({}, view, {serverPrefetch: view.created});
    return renderToString(createSSRApp(component, {text, path: file, file_url: v => `${BASE}${path_of(v)}`, picture_url: v => `${BASE}${path_of(v)}`}));
}

function path_of(file)
{
    return file.split('/').map(encodeURIComponent).join('/');
}
