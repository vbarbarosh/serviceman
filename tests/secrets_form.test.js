const assert = require('assert');
const component_drive = require('./component_drive');
const component_from_file = require('./component_from_file');
const path = require('path');
const test = require('node:test');
const {createSSRApp} = require('vue');
const {renderToString} = require('vue/server-renderer');

const PUBLIC = path.join(__dirname, '..', 'src', 'main', 'public');

// One in the library, one of a service's own, and a variable kept out of a service's config
const KEPT = {
    global: [{name: 'smtp_password', length: 20, given_to: []}],
    services: [{name: 'api_key', service: 'notes', length: 1}],
    env: [{name: 'DB_PASSWORD', service: 'shop', length: 32}],
};

// Home said 2 and the page it leads to listed 3
test('Home counts the secrets as their page lists them', async function (t) {
    t.mock.method(globalThis, 'fetch', async () => new Response(JSON.stringify(KEPT), {status: 200, headers: {'content-type': 'application/json'}}));
    const page = component_drive(await secrets_page());
    await page.load();
    const app = await component_from_file('serviceman.js', 'app');

    // Only now: with a document there vue would draw in it as it is imported
    globalThis.document = {documentElement: {dataset: {theme: 'dark'}}};
    t.after(function () {
        delete globalThis.document;
    });
    const home = component_drive(app, {$refs: {}});
    await home.secrets_count_read();
    assert.deepStrictEqual([page.rows.length, home.secrets_count], [3, '3']);
});

test('a secret of one character is not said to have "1 characters"', async function () {
    const secrets_form = await secrets_page();
    const known = Object.assign({}, secrets_form, {created: function () {}, data: () => Object.assign(secrets_form.data(), KEPT, {known: true})});
    const lengths = (await renderToString(createSSRApp(known))).match(/\d+ characters?\b/g);
    assert.deepStrictEqual(lengths, ['20 characters', '1 character', '32 characters']);
});

async function secrets_page()
{
    return (await import(path.join(PUBLIC, 'secrets_form.js'))).default;
}
