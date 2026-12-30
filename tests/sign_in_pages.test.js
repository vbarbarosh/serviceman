const assert = require('assert');
const render_sign_in_page = require('../src/main/src/helpers/render_sign_in_page');
const sign_in_page = require('../src/web-terminal/src/sign_in_page');
const test = require('node:test');
const vm = require('vm');

const REFUSED = 'That is not the token';
const PAGES = [
    {name: 'serviceman', html: page_of_serviceman},
    {name: 'The terminal', html: sign_in_page},
];

for (const page of PAGES) {
    test(`signing in to ${page.name}: what went wrong is said in words, never the browser's own`, async function () {
        const cases = [
            {typed: '  ', answers: () => assert.fail('nothing to ask'), says: 'Paste the token first', focused: 2},
            {typed: 'sm_1', answers: () => json_of(401, {error: REFUSED}), says: REFUSED},
            {typed: 'sm_1', answers: () => Promise.reject(new TypeError('Failed to fetch')), says: `${page.name} is not answering: try again once it is back`},
            {typed: 'sm_1', answers: () => new Response('<html>Bad gateway</html>', {status: 502}), says: `${page.name} answered 502`},
            {typed: 'sm_1', answers: () => json_of(500, {}), says: `${page.name} answered 500`},
            {typed: ' sm_1 ', answers: () => json_of(200, {}), says: '', reloads: 1},
        ];
        for (const item of cases) {
            const opened = page_opened(page.html(), item.answers);
            opened.token.value = item.typed;
            await opened.submit();
            assert.deepStrictEqual([opened.said.textContent, opened.token.focused, opened.reloads()], [item.says, item.focused || 1, item.reloads || 0], item.says);
            assert.deepStrictEqual(opened.asked, (item.typed.trim() === '') ? [] : [{token: 'sm_1'}]);
        }
    });

    test(`signing in to ${page.name}: what was said goes as the next try begins`, async function () {
        const waits = Promise.withResolvers();
        const answers = [json_of(401, {error: REFUSED}), waits.promise];
        const opened = page_opened(page.html(), () => answers.shift());
        opened.token.value = 'sm_1';
        await opened.submit();
        assert.strictEqual(opened.said.textContent, REFUSED);
        const second = opened.submit();
        assert.strictEqual(opened.said.textContent, '');
        waits.resolve(json_of(200, {}));
        await second;
        assert.strictEqual(opened.reloads(), 1);
    });
}

function json_of(status, body)
{
    return new Response(JSON.stringify(body), {status});
}

function page_of_serviceman()
{
    let html = '';
    render_sign_in_page({
        writeHead: function () {},
        end: function (text) {
            html = text;
        },
    });
    return html;
}

// The page's own script, its last, run with as much of a browser as it asks for
function page_opened(html, answers)
{
    const listeners = {};
    const asked = [];
    let reloads = 0;
    const token = {
        value: '',
        focused: 0,
        focus: function () {
            token.focused++;
        },
    };
    const said = {textContent: ''};
    const form = {
        addEventListener: function (name, handler) {
            listeners[name] = handler;
        },
    };
    const script = html.split('<script>').pop().split('</script>')[0];
    vm.runInNewContext(script, {
        document: {getElementById: v => ({form, token}[v] || said)},
        fetch: async function (url, options) {
            asked.push(JSON.parse(options.body));
            return answers();
        },
        location: {
            reload: function () {
                reloads++;
            },
        },
    });
    return {token, said, asked, reloads: () => reloads, submit: () => listeners.submit({preventDefault: function () {}})};
}
