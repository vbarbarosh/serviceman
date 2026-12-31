const assert = require('assert');
const component_drive = require('./component_drive');
const component_from_file = require('./component_from_file');
const test = require('node:test');

const NOTES = {name: 'notes', type: 'files', publish: {host: 'notes.localhost'}};

// It was asked again of the next service whose Settings were opened, one press from forgetting it
test('Remove… of one service is asked once, and never of another', async function (t) {
    const page = await page_of(t, 'notes');
    page.settings_at('remove');
    assert.deepStrictEqual([page.settings_start, page.emitted], ['remove', [['tab', 'settings']]]);

    const form = await form_of(page.settings_start);
    form.start_take();
    assert.deepStrictEqual([form.removing, form.editing, form.shown, form.emitted], [true, '', ['.svc-remove'], [['start_taken']]]);

    // The page lets it go then, and before it was taken up as well once another service is opened
    const {template, watch} = await component_from_file('serviceman.js', 'service_page');
    assert.match(template, /<service-form [^>]*:key="\('cards-' \+ view\.name \+ '-' \+ edit_key\)"[^>]*:start="settings_start"[^>]*@start_taken="settings_start = ''"/);
    page.settings_at('remove');
    page.view = {name: 'games'};
    watch['view.name'].handler.call(page, 'games');
    assert.strictEqual(page.settings_start, '');
});

test('Rename opens the Name card each time it is picked, and nothing opens by itself after a save', async function () {
    const form = await form_of('name');
    form.start_take();
    assert.deepStrictEqual([form.editing, form.removing, form.shown], ['name', false, ['#svc-name']]);
    form.section_cancel();
    form.start_take();
    assert.deepStrictEqual([form.editing, form.shown], ['name', ['#svc-name', '#svc-name']]);
    form.section_cancel();
    form.start = '';
    form.start_take();
    assert.deepStrictEqual([form.editing, form.shown.length, form.emitted.length], ['', 2, 2]);
});

test('what is picked takes the place of a card that is open, never of what is typed in one', async function () {
    const form = await form_of('');
    form.section_open('runs');
    form.start = 'remove';
    form.start_take();
    assert.deepStrictEqual([form.editing, form.removing], ['', true]);
    form.start = 'name';
    form.start_take();
    assert.deepStrictEqual([form.editing, form.removing], ['name', false], 'and of the question to remove it');

    form.draft.title = 'Notes in two columns';
    for (const start of ['remove', 'runs']) {
        form.start = start;
        form.start_take();
    }
    assert.deepStrictEqual([form.editing, form.removing, form.draft.title], ['name', false, 'Notes in two columns']);
    assert.deepStrictEqual(form.shown, ['.svc-remove', '#svc-name', '#svc-name', '#svc-name']);
});

async function page_of(t, name)
{
    t.mock.method(globalThis, 'fetch', async () => Response.json({config: {services: []}}));
    return component_drive(await component_from_file('serviceman.js', 'service_page'), {view: {name}, remotes: []});
}

// The cards of a service, led to `start`; shown: what of them was brought in view, in order
async function form_of(start)
{
    const out = component_drive(await component_from_file('service_form.js', 'service_form'), {original: NOTES, names: ['notes'], remotes: [], tied: [], stands: 'served', start});
    out.shown = [];
    out.$nextTick = function (then) {
        then.call(out);
    };
    out.$el = {
        querySelector: function (selector) {
            return {scrollIntoView: () => out.shown.push(selector)};
        },
    };
    return out;
}
