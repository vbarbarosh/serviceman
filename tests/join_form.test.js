const assert = require('assert');
const component_drive = require('./component_drive');
const path = require('path');
const test = require('node:test');

const PUBLIC = path.join(__dirname, '..', 'src', 'main', 'public');
const TOKEN = '0123456789abcdef'.repeat(4);
const JOIN = {token: TOKEN, tags_allowed: ['gpu'], name_prefix: 'auto-'};

test('Let machines join: the tags and the name step by step, then the command to run over there', async function (t) {
    const page = await form_of(null);
    const sent = joins_taken(t);
    assert.deepStrictEqual([page.kept, page.mode_now, page.steps.map(v => v.name)], [null, 'steps', ['Tags', 'Name']]);

    // Not a tag: Next waits, with its reason
    page.tags = 'gpu, e!';
    page.keydown_enter();
    assert.deepStrictEqual([page.step, page.step_ok], [0, {ok: false, why: 'e! is no tag: small letters, digits, - and _'}]);

    // As a service writes it, twice, in capitals: one tag each
    page.tags = '#GPU gpu, eu';
    page.keydown_enter();
    assert.deepStrictEqual([page.step, page.tags_list, page.steps.map(v => v.answer)], [1, ['gpu', 'eu'], ['gpu, eu', 'auto-…']]);

    page.prefix = '';
    await page.save();
    assert.deepStrictEqual(sent, [{token: page.kept.token, tags_allowed: ['gpu', 'eu'], name_prefix: 'auto-'}]);
    assert.match(page.kept.token, /^[0-9a-f]{64}$/);
    assert.strictEqual(page.command, `curl -fsSL http://server.tail1234.ts.net:3001/api/v1/install.sh | sh -s -- --token ${page.kept.token} --tag gpu --tag eu`);
    assert.deepStrictEqual([page.mode_now, page.changed, page.focused, page.emitted], ['page', false, 1, [['saved']]]);
});

test('Machines may join: what is typed is not what a machine meets until Save, and none join once that is asked', async function (t) {
    const page = await form_of(JOIN);
    const sent = joins_taken(t);
    assert.deepStrictEqual([page.changed, page.steps.map(v => v.name), page.token_line], [false, ['Tags', 'Name', 'Token'], 'the token stays as it is']);

    page.click_another_one();
    page.prefix = 'fleet-';
    assert.deepStrictEqual([page.changed, page.token_line, page.command.includes(TOKEN)], [true, 'another token: the one before lets no machine in', true]);

    page.token = 'short';
    await page.save();
    assert.deepStrictEqual([sent, page.bad, page.note], [[], true, 'At least 16 characters: Another one makes a good one']);

    page.token = 'f'.repeat(16);
    await page.save();
    assert.deepStrictEqual([sent, page.note, page.changed, page.command.includes('f'.repeat(16))], [[{token: 'f'.repeat(16), tags_allowed: ['gpu'], name_prefix: 'fleet-'}], 'saved', false, true]);

    await page.click_let_none_join();
    assert.deepStrictEqual([sent[1], page.kept, page.mode_now, page.tags, page.token.length, page.note], [null, null, 'steps', 'gpu', 64, 'no machine can add itself now']);
});

test('Let machines join: a refusal says why, and an answer that never came back is looked for', async function (t) {
    t.mock.timers.enable({apis: ['setTimeout']});
    const page = await form_of(JOIN);
    page.prefix = 'fleet-';
    const answers = [
        [500, {error: 'the config is not written: no room on the disk'}],
        null,
        [200, {join: {tags_allowed: ['gpu'], name_prefix: 'auto-'}}],
        [200, {join: {tags_allowed: ['gpu'], name_prefix: 'fleet-'}}],
    ];
    t.mock.method(globalThis, 'fetch', async function () {
        const answer = answers.shift();
        if (answer === null) {
            throw new TypeError('Failed to fetch');
        }
        return new Response(JSON.stringify(answer[1]), {status: answer[0]});
    });

    await page.save();
    assert.deepStrictEqual([page.note, page.bad, page.busy, page.kept.name_prefix, page.emitted], ['the config is not written: no room on the disk', true, false, 'auto-', []]);

    // The status still tells the old prefix once, then the new one
    const saving = page.save();
    while (answers.length > 0) {
        await new Promise(v => setImmediate(v));
        t.mock.timers.tick(600);
    }
    await saving;
    assert.deepStrictEqual([page.note, page.bad, page.kept.name_prefix, page.emitted], ['saved', false, 'fleet-', [['saved']]]);
});

async function form_of(join)
{
    const join_form = (await import(path.join(PUBLIC, 'join_form.js'))).default;
    const out = component_drive(join_form, {join, tailnet: 'server.tail1234.ts.net', port: 3001});
    out.focused = 0;
    out.$nextTick = async function () {};
    out.$refs = {
        command: {
            focus: function () {
                out.focused++;
            },
        },
    };
    return out;
}

// Every `join` block written, in order, in the array given back
function joins_taken(t)
{
    const out = [];
    t.mock.method(globalThis, 'fetch', async function (url, options) {
        assert.strictEqual(url, '/api/v1/join');
        out.push(JSON.parse(options.body).join);
        return new Response('{}');
    });
    return out;
}
