const assert = require('assert');
const component_drive = require('./component_drive');
const component_from_file = require('./component_from_file');
const test = require('node:test');

// A program and its arguments with no shell between (docs/config.md), and one given as a line
const BY_ARGV = {name: 'notes', type: 'shell', remote: 'laptop', publish: {host: 'notes.localhost', port: 8081}, argv: ['node', 'src/http.js']};
const BY_LINE = {name: 'shop', type: 'shell', remote: 'laptop', publish: {host: 'shop.localhost', port: 8082}, command: 'npm start'};

// Its page said "no command yet", and no Save went through: a line had to be written there, over an
// argv that ran well, before its name or its hours could change
test('a program the config gives as argv is changed on its page, and its argv stays', async function (t) {
    const form = await form_of(BY_ARGV);
    assert.deepStrictEqual([form.cmd.text, form.model.argv], ['', 'node src/http.js'], 'its field stands empty over what runs');

    const sent = answers(t);
    form.draft.title = 'My notes';
    await form.save(false);
    assert.deepStrictEqual(sent, [Object.assign({}, BY_ARGV, {title: 'My notes'})]);
    assert.deepStrictEqual([form.note, form.foot_changes], ['', []]);

    // A line typed into it takes its place, as before
    form.cmd_text('npm start');
    await form.save(false);
    assert.strictEqual(sent[1].command, 'npm start');
    assert.strictEqual(sent[1].argv, undefined);
});

// Save said nothing where something was wrong: the press looked lost
test('a Save goes to what is to be put right first, says it there, and sends nothing', async function (t) {
    const form = await form_of(BY_LINE);
    const sent = answers(t);
    form.cmd_text('');
    form.draft.title = 'Shop';
    await form.save(false);
    assert.strictEqual(form.problems.command, 'A program needs the line that runs it.');
    assert.deepStrictEqual([form.shown, form.note], [['.svc-set .wrong'], ''], 'the bar does not say it a second time');
    assert.deepStrictEqual(sent, []);
});

// What the form sends, each answered as saved
function answers(t)
{
    const out = [];
    t.mock.timers.enable({apis: ['setTimeout']});
    t.mock.method(globalThis, 'fetch', async function (url, options) {
        out.push(JSON.parse(options.body).service);
        return new Response('{"ok": true}');
    });
    return out;
}

// The Settings of a service as its page opens them; shown: what of them was gone to, in order
async function form_of(entry)
{
    const out = component_drive(await component_from_file('service_form.js', 'service_form'), {original: entry, names: [], remotes: [{name: 'laptop', title: 'Laptop', phase: 'online'}], tied: []});
    out.shown = [];
    out.$nextTick = async function () {};
    out.$el = {
        querySelector: function (selector) {
            return {scrollIntoView: () => out.shown.push(selector), matches: () => true, focus: function () {}};
        },
    };
    return out;
}
