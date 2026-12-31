const assert = require('assert');
const path = require('path');
const test = require('node:test');

const PUBLIC = path.join(__dirname, '..', 'src', 'main', 'public');

// Nothing given: an answer more is what a test is about
const NONE = {label: 'the notes agent', every: false, remotes_chosen: [], rights_chosen: [], folders: '', fence_with: [], services_every: false, services_chosen: [], apps_own: true};
const READ_ALL = ['status', 'metrics', 'processes', 'ports', 'disks', 'packages', 'containers', 'vulnerabilities'];

test('a section changed is said by its level, and a choice that is no level by its rights', async function () {
    const said = await changes_said_of();
    assert.deepStrictEqual(said({}, {}), []);
    assert.deepStrictEqual(said({rights_chosen: ['files_read'], folders: '~/notes'}, {rights_chosen: ['files'], folders: '~/notes'}), ['Files Read → Write']);
    assert.deepStrictEqual(said({}, {rights_chosen: READ_ALL.concat(['terminals', 'forwards_read'])}), ['Machines None → Read', 'Terminals None → Write', 'Forwards None → Read']);
    assert.deepStrictEqual(said({rights_chosen: READ_ALL}, {rights_chosen: ['status']}), ['Machines Read → Some']);
    assert.deepStrictEqual(said({rights_chosen: ['status']}, {rights_chosen: ['status', 'metrics']}), ['right metrics added']);
    assert.deepStrictEqual(said({rights_chosen: ['status']}, {rights_chosen: ['ports']}), ['right status → ports']);
    assert.deepStrictEqual(said({rights_chosen: ['apps', 'app_folders']}, {rights_chosen: ['apps', 'app_folders', 'versions'], services_every: true, apps_own: false}), ['Apps Create → Write']);
    assert.deepStrictEqual(said({rights_chosen: ['apps']}, {rights_chosen: ['apps'], apps_own: false}), ['apps its own → any']);
});

test('which app folders the new versions are of is said by name', async function () {
    const said = await changes_said_of();
    function versions_of(services_chosen, services_every) {
        return {rights_chosen: ['versions'], services_chosen, services_every};
    }
    assert.deepStrictEqual(said(versions_of(['shop'], false), versions_of(['shop', 'wiki'], false)), ['new versions of wiki added']);
    assert.deepStrictEqual(said(versions_of([], true), versions_of(['shop', 'wiki'], false)), ['new versions of every app → shop, wiki']);
    assert.deepStrictEqual(said(versions_of(['shop'], false), versions_of([], false)), ['new versions of shop removed']);
});

test('a folder, what a fence has besides, a machine and the label are said each by itself, and what a level takes with it is not said twice', async function () {
    const said = await changes_said_of();
    const files = {rights_chosen: ['files'], folders: '~/notes'};
    const fenced = {rights_chosen: ['terminals_fenced'], folders: '~/notes', fence_with: ['internet']};
    assert.deepStrictEqual(said(files, {rights_chosen: ['files'], folders: '~/notes\n\n ~/wiki '}), ['folder ~/wiki added']);
    assert.deepStrictEqual(said(files, {rights_chosen: ['files'], folders: ' ~/notes '}), [], 'spaces around it are none of it');
    assert.deepStrictEqual(said(files, {rights_chosen: ['files'], folders: '~/wiki'}), ['folder ~/notes → ~/wiki']);
    assert.deepStrictEqual(said(files, {folders: '~/wiki'}), ['Files Write → None']);
    assert.deepStrictEqual(said(fenced, Object.assign({}, fenced, {fence_with: ['ai-box']})), ['internet removed', 'ai-box added']);
    assert.deepStrictEqual(said(fenced, Object.assign({}, fenced, {rights_chosen: ['terminals'], fence_with: []})), ['Terminals Fenced → Write']);
    assert.deepStrictEqual(said({remotes_chosen: ['laptop', 'vps1']}, {remotes_chosen: ['laptop']}), ['machine vps1 removed']);
    assert.deepStrictEqual(said({remotes_chosen: ['laptop']}, {remotes_chosen: ['laptop'], every: true}), ['machines laptop → every one']);
    assert.deepStrictEqual(said({every: true}, {remotes_chosen: ['laptop', 'vps1', 'vps2', 'server']}), ['machines every one → 4']);
    assert.deepStrictEqual(said({every: true}, {}), ['machines every one → none']);
    assert.deepStrictEqual(said({}, {label: ''}), ['label the notes agent → none']);
});

// The bar stands over the page: a path of two hundred letters took six lines of a phone
test('a long folder and a long label are said without their middle, and compared whole', async function () {
    const said = await changes_said_of();
    const [one, longer] = [30, 31].map(v => `~/projects/of-the-year/${'a'.repeat(v)}/the-notes-of-it`);
    const short = '~/projects/of-the-y…aaa/the-notes-of-it';
    assert.deepStrictEqual(said({rights_chosen: ['files']}, {rights_chosen: ['files'], folders: one}).map(v => v.length < 60), [true]);
    assert.deepStrictEqual(said({rights_chosen: ['files'], folders: '~/notes'}, {rights_chosen: ['files'], folders: `~/notes\n${one}`}), [`folder ${short} added`]);
    assert.deepStrictEqual(said({rights_chosen: ['files'], folders: longer}, {rights_chosen: ['files'], folders: one}), [`folder ${short} → ${short}`], 'said the same, and two folders for all that');
    assert.deepStrictEqual(said({}, {label: 'x'.repeat(100)}), [`label the notes agent → ${'x'.repeat(19)}…${'x'.repeat(19)}`]);
    assert.deepStrictEqual(said({}, {label: 'x'.repeat(40)}), [`label the notes agent → ${'x'.repeat(40)}`]);
});

async function changes_said_of()
{
    const token_changes_said = (await import(path.join(PUBLIC, 'token_changes_said.js'))).default;
    return function (was, now) {
        return token_changes_said(Object.assign({}, NONE, was), Object.assign({}, NONE, now));
    };
}
