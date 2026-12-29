const assert = require('assert');
const component_drive = require('./component_drive');
const component_from_file = require('./component_from_file');
const ignore = require('@vbarbarosh/node-helpers/src/ignore');
const path = require('path');
const test = require('node:test');
const {registerHooks} = require('node:module');

const PUBLIC = path.join(__dirname, '..', 'src', 'main', 'public');
const FAILED = {
    error: 'the new version of hi failed, and the version before is back and runs: its program ended (code 1) before anything answered on 127.0.0.1:3100',
    kept: 'old',
    step: 'start',
    said: ['Error: Cannot find module \'./draw\'', 'Node.js v24.4.1'],
};

// file_manager/... is a page's address: its file is in the module's ui folder
registerHooks({
    resolve: (spec, context, next) => next(spec.startsWith('file_manager/') ? path.join(__dirname, '..', 'modules', 'file_manager', 'ui', spec.slice(13)) : spec, context),
});

// The version before runs again by the time the page hears of it, so what the one that failed
// printed is nowhere else on the page
test('a new version that failed says why on the app\'s card, with what it printed', async function (t) {
    const service_drop = (await import(path.join(PUBLIC, 'service_drop.js'))).default;
    const answers = [new Response(JSON.stringify(FAILED), {status: 502}), new Response(JSON.stringify({error: 'hi is busy taking its new version: try again when it is done'}), {status: 409}), new Response('{}', {status: 200})];
    t.mock.method(globalThis, 'fetch', async () => answers.shift());
    const card = component_drive(service_drop, {state: {listen: {port: 3000}, apps: null, services: [{name: 'hi', type: 'shell', app_folder: '/srv/hi', publish: {hosts: ['hi.localhost']}}], remotes: []}});
    const given = {folder: [{path: 'hi/bin/run', file: new File(['#!/bin/sh'], 'run')}]};
    await card.give(given, 'hi');
    assert.deepStrictEqual([card.sent.busy, card.sent.error, card.sent.said], [false, FAILED.error, FAILED.said]);
    await card.give(given, 'hi');
    assert.deepStrictEqual([card.sent.error, card.sent.said], ['hi is busy taking its new version: try again when it is done', []], 'one refused printed nothing');
    await card.give(given, 'hi');
    assert.deepStrictEqual([card.sent.error, card.sent.said], ['', []]);
    assert.match(service_drop.template, /<pre v-if="\(sent\.said\.length > 0\)" class="svc-note-lines">\{\{ sent\.said\.join\('\\n'\) \}\}<\/pre>/);
});

test('a new version that failed says why on the app\'s own page, and is sent again from there', async function (t) {
    const answers = [new Response(JSON.stringify(FAILED), {status: 502}), new Response('{}', {status: 200})];
    t.mock.method(globalThis, 'fetch', async function (url) {
        return url.endsWith('/replace') ? answers.shift() : new Response(JSON.stringify({path: '/srv/hi.new', items: []}), {status: 200});
    });
    globalThis.XMLHttpRequest = files_taken;
    t.after(() => delete globalThis.XMLHttpRequest);
    const service_page = await component_from_file('serviceman.js', 'service_page');
    const view = {name: 'hi', type: 'shell', version_folder: '/srv/hi', instances: [{remote: 'laptop'}]};
    const page = component_drive(service_page, {view, remotes: []});
    page.version_new = {label: 'hi.zip', top: '', files: 1, entries: [{name: 'bin/run', dir: false, mode: 0o755, mtime_s: 0, bytes: async () => Buffer.from('#!/bin/sh')}], service: 'hi', done: false, error: null, said: []};
    await page.version_replace();
    assert.deepStrictEqual([page.version_new.done, page.version_new.error, page.version_new.said, page.version_busy], [false, FAILED.error, FAILED.said, false]);
    await page.version_replace();
    assert.deepStrictEqual([page.version_new.done, page.version_new.error, page.version_new.said], [true, null, []], 'what the one before printed is gone with its error');
    assert.match(service_page.template, /<pre v-if="\(version_new\.said\.length > 0\)" class="svc-note-lines">\{\{ version_new\.said\.join\('\\n'\) \}\}<\/pre>/);
});

// The browser's older request, as the page sends the files with it: the machine takes them all
function files_taken()
{
    const out = {
        upload: {},
        open: ignore,
        send: function () {
            Object.assign(out, {status: 200, responseText: '{}'});
            out.onload();
        },
    };
    return out;
}
