const assert = require('assert');
const component_drive = require('./component_drive');
const component_from_file = require('./component_from_file');
const test = require('node:test');

const NOTES = {name: 'notes', type: 'files', publish: {host: 'notes.localhost'}};
const LAID = [{key: 'left', cards: ['runs', 'name']}, {key: 'right', cards: ['address']}, {key: 'rest', cards: []}];

// It was asked again of the next service whose Settings were opened, one press from forgetting it
test('Remove… of one service is asked once, and never of another', async function (t) {
    const page = await page_of(t, 'notes');
    page.settings_at('remove');
    assert.deepStrictEqual([page.settings_start, page.emitted], ['remove', [['tab', 'settings']]]);

    const form = await form_of(page.settings_start);
    form.start_take();
    assert.deepStrictEqual([form.removing, form.shown, form.emitted], [true, ['#svc-remove'], [['start_taken']]]);

    // The page lets it go then, and before it was taken up as well once another service is opened
    const {template, watch} = await component_from_file('serviceman.js', 'service_page');
    assert.match(template, /<service-form [^>]*:key="form_key"[^>]*:start="settings_start"[^>]*@start_taken="settings_start = ''"/);
    page.settings_at('remove');
    page.view = {name: 'games'};
    watch['view.name'].handler.call(page, 'games');
    assert.deepStrictEqual([page.settings_start, page.form_key], ['', 1], 'another form, where nothing is asked');
});

test('Rename puts the cursor in its name each time it is picked, and nothing is gone to by itself after a save', async function () {
    const form = await form_of('name');
    form.start_take();
    form.start_take();
    assert.deepStrictEqual([form.removing, form.shown, form.focused], [false, ['#svc-name', '#svc-name'], ['#set-name', '#set-name']]);
    form.start = '';
    form.start_take();
    assert.deepStrictEqual([form.shown.length, form.emitted.length], [2, 2]);
});

test('what is picked in the menu leaves all that is typed as it is', async function () {
    const form = await form_of('');
    form.draft.title = 'Notes in two columns';
    for (const start of ['remove', 'name', 'github']) {
        form.start = start;
        form.start_take();
    }
    assert.deepStrictEqual([form.removing, form.led_to, form.foot_changes], [true, 'github', ['title none → Notes in two columns']]);
    assert.deepStrictEqual(form.shown, ['#svc-remove', '#svc-name', '#svc-github']);
});

test('what was picked before its Settings were read is gone to once they are', async function () {
    const form = await form_of('name', []);
    form.start_take();
    assert.deepStrictEqual([form.shown, form.emitted], [[], []]);
    form.laid = LAID;
    form.start_take();
    assert.deepStrictEqual([form.shown, form.emitted], [['#svc-name'], [['start_taken']]]);
});

async function page_of(t, name)
{
    t.mock.method(globalThis, 'fetch', async () => Response.json({config: {services: []}}));
    return component_drive(await component_from_file('serviceman.js', 'service_page'), {view: {name}, remotes: []});
}

// The Settings of a service, led to `start`, their cards where `laid` has them; shown: what of them was
// brought in view, focused: what was given the cursor, both in order
async function form_of(start, laid = LAID)
{
    const out = component_drive(await component_from_file('service_form.js', 'service_form'), {original: NOTES, names: ['notes'], remotes: [], tied: [], stands: 'served', start});
    Object.assign(out, {laid, shown: [], focused: []});
    out.$nextTick = function (then) {
        then.call(out);
    };
    out.$el = {
        querySelector: function (selector) {
            return {scrollIntoView: () => out.shown.push(selector), focus: () => out.focused.push(selector), select: function () {}};
        },
    };
    return out;
}
