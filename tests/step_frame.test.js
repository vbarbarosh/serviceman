const assert = require('assert');
const component_drive = require('./component_drive');
const component_live = require('../modules/data_browser/tests/component_live');
const fs = require('fs');
const path = require('path');
const test = require('node:test');
const {createSSRApp, nextTick} = require('vue');
const {renderToString} = require('vue/server-renderer');

const PUBLIC = path.join(__dirname, '..', 'src', 'main', 'public');
const MODULES = path.join(__dirname, '..', 'modules');
const GB = 1024*1024*1024;

// A step of a form is an object with a name and a question; its line, says, is in the same one
const RE_STEP = /name: [^,]+, question: /;
// A form that asks for one machine, in a step of its own or beside what it will run
const RE_MACHINE_ASKED = /question: '(?:Which machine|Where will it run)|>Run from</;

function source_of(file)
{
    return fs.readFileSync(file, 'utf8');
}

// Every form that makes something, by its file, the page's own and the modules'
function forms_of()
{
    const dirs = [PUBLIC].concat(fs.readdirSync(MODULES).map(v => path.join(MODULES, v, 'ui')).filter(v => fs.existsSync(v)));
    const files = dirs.flatMap(v => fs.readdirSync(v).filter(vv => vv.endsWith('.js')).map(vv => path.join(v, vv)));
    return files.filter(v => RE_STEP.test(source_of(v)));
}

// What each button of a drawn piece says, in order
function button_labels(html)
{
    return [...html.matchAll(/<button[^>]*>([\s\S]*?)<\/button>/g)].map(v => v[1].replace(/<[^>]*>/g, '').trim());
}

async function machine_card_of()
{
    return (await import(path.join(PUBLIC, 'machine_card.js'))).default;
}

// The kit frames every form the same way: a card, its steps in a band, one question with a line
// under it; a form drawn bare would fall out of the kit
test('every create form stands in the step frame, a line under each question', function () {
    const forms = forms_of();
    assert.ok(forms.length > 8, `${forms.length} forms were found`);
    for (const file of forms) {
        const name = path.basename(file);
        const text = source_of(file);
        assert.match(text, /<step-frame /, `${name} stands in the frame`);
        for (const line of text.split('\n').filter(v => RE_STEP.test(v))) {
            assert.match(line, /\bsays\b/, `${name}: ${line.trim().slice(0, 60)} has its line`);
        }
    }
});

test('the frame draws its band of steps, Step n of m on a phone, and its foot bar', function () {
    const text = source_of(path.join(PUBLIC, 'step_frame.js'));
    for (const part of ['sf-head', 'sf-band', 'sf-phone-steps', 'sf-body', 'sf-says', 'sf-foot', 'sf-summary', 'sf-side', 'sf-acts']) {
        assert.ok(text.includes(`class="${part}"`) || text.includes(`class="${part} `), `the frame has ${part}`);
    }
});

// On one page the questions may be five windows long: the button that saves scrolled away to the
// top of them, and Cancel alone waited under the last one
test('on one page Cancel stands beside the button that makes or saves, in the side that stays in view', async function () {
    const step_frame = (await import(path.join(PUBLIC, 'step_frame.js'))).default;
    const props = {title: 'Edit id = 7', steps: [{key: 'text', name: 'Row', question: 'What does it hold?', says: '', answer: ''}], step: 0, create_label: 'Save'};
    const drawn = {};
    for (const mode of ['page', 'steps']) {
        const html = await renderToString(createSSRApp(step_frame, Object.assign({mode}, props)));
        const [side, foot] = ['sf-side', 'sf-foot'].map(v => html.split(`<div class="${v}">`)[1]);
        drawn[mode] = {
            side: (side === undefined) ? null : button_labels(side),
            foot: (foot === undefined) ? null : button_labels(foot),
        };
    }
    assert.deepStrictEqual(drawn.page, {side: ['Cancel', 'Save'], foot: null}, 'both in the side, and no bar under the questions');
    assert.deepStrictEqual(drawn.steps, {side: null, foot: ['Cancel', 'Save']}, 'a step has them at its foot');

    // A box with its overflow hidden is what a sticky one in it sticks to, and that box never
    // scrolls: the frame clips instead
    const css = source_of(path.join(PUBLIC, 'serviceman.css'));
    assert.match(css, /\n\.step-frame \{\n[^}]*\n    overflow: clip;\n\}/, 'the frame lets its side stick');
    assert.match(css, /\n\.sf-side \{\n    position: sticky;\n    top: 0;\n[^}]*\n    max-height: calc\(100cqh - [^}]*\}/, 'the side stays, no taller than the window');
    assert.match(css, /\nmain > section:has\(\.sf-side\) \{\n    container-type: size;\n\}/, 'the window is what it is measured by');
    assert.match(css, /\n    \.sf-side \{\n        position: static;\n        max-height: none;\n    \}/, 'on a phone it stands under the questions');
});

// What an edit starts from is read first: until it is, there is nothing to save, and the button
// says so by being off, on one page and step by step
test('the button that makes or saves is off while there is nothing to', async function () {
    const step_frame = (await import(path.join(PUBLIC, 'step_frame.js'))).default;
    const props = {title: 'Edit id = 7', steps: [{key: 'text', name: 'Row', question: 'What does it hold?', says: '', answer: ''}], step: 0, create_label: 'Save'};
    const drawn = [];
    for (const mode of ['page', 'steps']) {
        for (const more of [{}, {can_create: false}, {busy: true}]) {
            const html = await renderToString(createSSRApp(step_frame, Object.assign({mode}, props, more)));
            drawn.push(/<button[^>]* class="primary"[^>]*>[^<]*<\/button>/.exec(html)[0].includes(' disabled'));
        }
    }
    assert.deepStrictEqual(drawn, [false, true, true, false, true, true]);
});

// "The name first" under a name typed since is wrong: what a press of Create said goes with the
// next answer. How Create itself goes is said till it is done, whatever is typed
test('what a form said of its answers is gone once one is typed in or picked', async function (t) {
    const step_frame = (await import(path.join(PUBLIC, 'step_frame.js'))).default;
    const frame = component_live(step_frame, {title: 'New door name', steps: [{key: 'name', name: 'Name', question: 'Which name?', says: '', answer: ''}], step: 0, mode: 'page', busy: false});
    t.after(frame.close);
    frame.vm.click_tile({target: {closest: () => null}});
    assert.deepStrictEqual(frame.emitted, [], 'a click beside the tiles answers nothing');
    frame.vm.click_tile({target: {closest: () => ({})}});
    frame.vm.typed();
    frame.props.busy = true;
    await nextTick();
    frame.vm.typed();
    assert.deepStrictEqual(frame.emitted, [['typed'], ['typed']]);

    const noting = forms_of().filter(v => / note: /.test(source_of(v)) && /this\.note = /.test(source_of(v)));
    assert.ok(noting.length > 12, `${noting.length} forms say what is wrong at their foot`);
    for (const file of noting) {
        assert.match(source_of(file), /<step-frame [^\n]* @typed="/, `${path.basename(file)} lets go of what it said`);
    }
});

// A form may turn to one page in the very moment its step changes, once what it makes is made
test('the keys go to the step opened, and nowhere when no step is drawn', async function () {
    const step_frame = (await import(path.join(PUBLIC, 'step_frame.js'))).default;
    const frame = component_drive(step_frame, {title: 'New door name', steps: [], step: 0, mode: 'steps'});
    const taken = [];
    for (const body of [undefined, null, {querySelector: () => null, focus: () => taken.push('step')}]) {
        frame.$refs = {body};
        frame.keys_take();
    }
    assert.deepStrictEqual(taken, ['step']);
});

// A machine is picked from its tile wherever a form asks for one, never from a list
test('a form that asks for a machine draws the machines as tiles', function () {
    const asking = forms_of().filter(v => RE_MACHINE_ASKED.test(source_of(v)));
    assert.ok(asking.length > 3, `${asking.length} forms ask for a machine`);
    for (const file of asking) {
        assert.match(source_of(file), /<machine-tile /, `${path.basename(file)} draws machine tiles`);
    }
});

test('a machine online says what it is, its services and its free memory, with a meter', async function () {
    const machine_card = await machine_card_of();
    const card = machine_card({name: 'laptop', title: 'this computer', phase: 'online', left_at: null, machine: {mem: {free: 6*GB, total: 16*GB}}}, 'laptop', 4);
    assert.deepStrictEqual(card.lines, ['this computer · 4\u00a0services', '6.0 GB of 16 GB free']);
    assert.strictEqual(card.dot, 'on');
    assert.strictEqual(card.away, false);
    assert.strictEqual(card.meter.low, false);
    assert.ok(Math.abs(card.meter.used - 0.625) < 0.001);
});

test('a machine short of memory has its meter orange', async function () {
    const machine_card = await machine_card_of();
    const card = machine_card({name: 'server', title: 'at home', phase: 'online', left_at: null, machine: {mem: {free: 0.4*GB, total: 4*GB}}}, undefined, 1);
    assert.deepStrictEqual(card.lines, ['at home · 1\u00a0service', '410 MB of 4.0 GB free']);
    assert.strictEqual(card.meter.low, true);
});

test('a machine offline says since when, and has no meter', async function () {
    const machine_card = await machine_card_of();
    const left_at = new Date(2026, 9, 19, 8, 12).getTime();
    const card = machine_card({name: 'desktop', title: '', phase: 'offline', left_at, machine: null}, 'server', 2);
    assert.deepStrictEqual(card.lines, ['2\u00a0services', 'offline since 19 Oct 08:12'], 'with its day, for it was not today');
    assert.strictEqual(card.dot, 'off');
    assert.strictEqual(card.away, true);
    assert.strictEqual(card.meter, null);
});

test('a machine that keeps files says its free disk where it says its services', async function () {
    const machine_card = await machine_card_of();
    const card = machine_card({name: 'vps1', title: 'rented', phase: 'online', left_at: null, machine: {mem: {free: 3*GB, total: 8*GB}, disk: {free: 120*GB, total: 160*GB}}}, 'server', 6, true);
    assert.deepStrictEqual(card.lines, ['rented · 120\u00a0GB\u00a0disk\u00a0free', '3.0 GB of 8.0 GB free'], 'the disk free stays one word, so the line breaks before it');
});

test('a machine that never connected says so, its title the same as its name left out', async function () {
    const machine_card = await machine_card_of();
    const card = machine_card({name: 'vps2', title: 'vps2', phase: 'offline', left_at: null, machine: null}, undefined, 0);
    assert.deepStrictEqual(card.lines, ['0\u00a0services', 'not connected yet']);
});

// Half a window wide, one page left the questions a column narrower than a phone, and they were
// still laid out for the whole window: tiles read D…, A…, P…, a right's Write stood out of its row
test('what a question is answered in folds by the room it has, not by the window', function () {
    const css = source_of(path.join(PUBLIC, 'serviceman.css'));
    assert.match(css, /\n\.sf-body,\n\.sf-sections,\n\.app-data \{\n    container: form-room \/ inline-size;\n\}/, 'the box the questions stand in is what they are measured by');
    const blocks = [...css.matchAll(/\n@(container|media) ([^{]*) \{\n([\s\S]*?)\n\}/g)].map(v => ({by: `${v[1]} ${v[2]}`, text: v[3]}));
    const rules = {
        '    .kind-tiles.three {\n        grid-template-columns: repeat(2, minmax(0, 1fr));': 'container form-room (max-width: 35.5rem)',
        '    .sf-counts {\n        grid-template-columns: minmax(0, 1fr);': 'container form-room (max-width: 35.5rem)',
        '    .sf-rights .sf-li {\n        flex-wrap: wrap;': 'container form-room (max-width: 44rem)',
        '    .sf-rights .sf-li.tk-under {\n        padding-left: 14px;': 'container form-room (max-width: 44rem)',
    };
    for (const [rule, by] of Object.entries(rules)) {
        assert.deepStrictEqual(blocks.filter(v => v.text.includes(rule)).map(v => v.by), [by], rule.trim().split(' {')[0]);
    }
});

// Four machines a row, whatever the room: on a wide window, beside what the form makes, each tile was
// 141 px, its name over three lines and its address broken in a word
test('machines stand as many a row as the room holds, none narrower than its lines are read in', function () {
    const css = source_of(path.join(PUBLIC, 'serviceman.css'));
    const columns = [...css.matchAll(/([^{}]*)\{([^{}]*)\}/g)].filter(v => /\.machine-cards\s*(,|$)/.test(v[1].trim())).map(v => v[2].match(/grid-template-columns: (.*);/)).filter(v => v !== null).map(v => v[1]);
    assert.deepStrictEqual(columns, ['repeat(4, minmax(0, 1fr))', 'repeat(auto-fill, minmax(min(15rem, 100%), 1fr))'], 'the last one is what counts, at every width');
});
