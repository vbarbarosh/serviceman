const assert = require('assert');
const component_drive = require('./component_drive');
const fs = require('fs');
const path = require('path');
const test = require('node:test');

const ROOT = path.join(__dirname, '..');
const PUBLIC = path.join(ROOT, 'src', 'main', 'public');

function text_of(...parts)
{
    return fs.readFileSync(path.join(ROOT, ...parts), 'utf8');
}

// "Uptime Kuma a docker image on server uptime.localhost" read as one sentence
test('what a head says of a thing is told apart by dots, its title first', function () {
    assert.match(text_of('src/main/public/serviceman.css'), /\n\.item-line > :not\(\.tag, :last-child\)::after \{\n[^}]*content: '·';/);
    const page = text_of('src/main/public/serviceman.js');
    const from = page.indexOf('<div class="item-line"', page.indexOf('const service_page = {'));
    const line = page.slice(from, page.indexOf('</div>', from));
    assert.ok(line.indexOf('view.title') < line.indexOf('kind_said'), line);
});

// A machine named with one long word took the whole row of chips, and a path pushed the page past
// the edge of a phone
test('a long name in a chip is cut with …, and a long word breaks inside a card on a phone', function () {
    const styles = text_of('src/main/public/serviceman.css');
    assert.match(styles, /\n\.dt-chip-name \{\n    overflow: hidden;\n    max-width: 40ch;\n    text-overflow: ellipsis;\n\}/);
    assert.match(styles, /\n\.term-lead,\n\.term-band > b \{\n    min-width: 0;\n    overflow-wrap: anywhere;\n\}/);
    assert.match(text_of('src/main/public/services_pane.js'), /<span class="dt-chip-name">on \{\{ place\.title \}\}<\/span>/);
    assert.match(text_of('src/main/public/volumes_pane.js'), /<span class="dt-chip-name">\{\{ chip\.label \}\}<\/span>/);
    assert.match(text_of('src/main/public/addresses_pane.js'), /<span class="dt-chip-name">the door of \{\{ place_title \}\}<\/span>/);
});

// A tick box went as wide as its row once it had the focus, and a text box shrank when it was clicked
test('what has the focus in a form step by step keeps its size', function () {
    const sized = text_of('src/main/public/serviceman.css').match(/^[^{}]*\.step-frame [^{}]*:focus[^{}]*\{[^}]*\bwidth:[^}]*\}/gm);
    assert.strictEqual(sized, null);
});

// Its Close led to where the crumbs do, and Save shone on a file nobody had touched. A file changed
// on the disk is applied by a Save with nothing changed here
test('Config: Save stands out once something is changed, and can be pressed all the same', function () {
    const page = text_of('src/main/public/serviceman.js');
    const editor = page.slice(page.indexOf('const config_editor = {'), page.indexOf('\n};', page.indexOf('const config_editor = {')));
    assert.match(editor, /<button type="button" class="editor-save" :class="\{primary: changed\}" :disabled="\(busy \|\| \(hash === null\)\)" @click="save">Save<\/button>/);
    assert.doesNotMatch(editor, />Close</);
});

// The hidden inputs a page of files picks its new version with stand beside the ⋯
test('on a phone a ⋯ that is all a head can do stands beside the name', function () {
    assert.match(text_of('src/main/public/serviceman.css'), /\n    \.item-acts:has\(> \.item-menu-wrap:first-child\) \{\n        width: auto;\n    \}/);
});

// The name that leads home and a link in a card's head are one line of text tall
test('where a finger points, the top of the page takes what is over and under it too', function () {
    const coarse = text_of('src/main/public/serviceman.css').match(/\n@media \(pointer: coarse\) \{\n[^]*?\n\}\n/)[0];
    assert.match(coarse, /    header \.brand::after,\n    #find::after,\n    \.card-head \.link::after \{\n        position: absolute;\n        inset: -12px 0;\n/);
    assert.match(coarse, /    \.crumb-link \{\n        margin-block: -12px;\n        padding-block: 12px;\n/);
});

// "Services on server" stood under a head that says Home server, beside "Databases on Home server"
test('a machine\'s services are listed under its title', async function () {
    const services_pane = (await import(path.join(PUBLIC, 'services_pane.js'))).default;
    const props = {state: {services: [], remotes: [{name: 'server', title: 'Home server', tags: []}, {name: 'vps1', title: '', tags: []}]}, remotes: [], embedded: true};
    const pane = component_drive(services_pane, Object.assign({remote: 'server'}, props));
    assert.strictEqual(pane.place.title, 'Home server');
    assert.match(services_pane.template, /'Services on ' \+ \(\(place === null\) \? remote : place\.title\)/);
});

// "already answers at 127.0.0.1:9100" and "kept by serviceman" are words, not a command
test('a Settings card draws as code only what runs', async function () {
    assert.match(text_of('src/main/public/serviceman.css'), /\n\.svc-cards\.grid #svc-runs:not\(\.open, \.words\) \.svc-sum > span:first-child \{/);
    assert.match(text_of('src/main/public/service_form.js'), /const words = \(item\.id === 'runs'\) && \['external', 'files'\]\.includes\(this\.m\.type\);/);
});

// On a full-HD screen Boards, GitHub and Remove went across the page, the button a thousand pixels
// away from the words it is about
test('a Settings card of one line is half a wide page, its button beside its words', function () {
    const wide = text_of('src/main/public/serviceman.css').match(/\n@media \(min-width: 1500px\) \{\n    \.svc-cards\.grid\.rf-cards \{\n[^]*?\n\}\n/)[0];
    assert.match(wide, /\n    \.svc-cards\.grid\.rf-cards #rf-boards:not\(\.open\),\n    \.svc-cards\.grid \.svc-github:not\(\.open\) \{\n        grid-column: span 2;\n    \}\n/);
    assert.match(wide, /\n    \.svc-remove \{\n        width: calc\(50% - 9px\);\n    \}\n/);
});

// The rows of a clone's form showed in the strip under its buttons
test('a form that makes a service keeps no room under the bar of its buttons', function () {
    assert.match(text_of('modules/file_manager/ui/file_manager.css'), /\n\.svc:has\(> \.svc-create\) \{\n    padding-bottom: 0;\n\}/);
    assert.match(text_of('src/main/public/service_form.js'), /\? 'stays its own and is not copied' : 'stay its own and are not copied'/);
});
