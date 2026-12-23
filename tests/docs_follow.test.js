const assert = require('assert');
const test = require('node:test');

class Element {}

class PopStateEvent {
    constructor(type) {
        this.type = type;
    }
}

// The page opens what a link to Documentation names with no load of its own: the address first,
// then `popstate`, by which everything here is drawn. What a person does to get a tab of their
// own stays the browser's.
test('a press of a link to a doc opens it in this page, and the browser keeps its own', async function (t) {
    const docs_follow = (await import('../src/main/public/docs_follow.js')).default;
    const said = [];
    const history = {
        pushState: (state, title, address) => said.push(['push', address]),
        replaceState: (state, title, address) => said.push(['replace', address]),
    };
    const window = {history, location: {href: 'http://page/docs/tokens'}, dispatchEvent: v => said.push([v.type])};
    Object.assign(globalThis, {Element, PopStateEvent, window});
    t.after(function () {
        delete globalThis.Element;
        delete globalThis.PopStateEvent;
        delete globalThis.window;
    });

    const heard = [];
    docs_follow({addEventListener: (name, fn) => heard.push([name, fn])});
    assert.deepStrictEqual(heard.map(v => v[0]), ['click']);

    // The icon inside the link is what a press lands on
    function press(link, keys) {
        const event = Object.assign({
            target: Object.assign(new Element(), {closest: v => ((v === 'a[href="/docs"], a[href^="/docs/"]') ? link : null)}),
            defaultPrevented: false,
            preventDefault: () => said.push(['kept from the browser']),
        }, keys);
        heard[0][1](event);
        return said.splice(0);
    }
    const secrets = {href: 'http://page/docs/secrets', target: ''};
    assert.deepStrictEqual(press(secrets), [['kept from the browser'], ['push', secrets.href], ['popstate']]);

    // The one open already: its top, and nothing more to go back through
    const tokens = {href: 'http://page/docs/tokens', target: ''};
    assert.deepStrictEqual(press(tokens), [['kept from the browser'], ['replace', tokens.href], ['popstate']]);

    for (const key of ['ctrlKey', 'metaKey', 'shiftKey', 'altKey', 'defaultPrevented']) {
        assert.deepStrictEqual(press(secrets, {[key]: true}), [], key);
    }
    assert.deepStrictEqual(press(Object.assign({}, secrets, {target: '_blank'})), [], 'a tab of its own');
    assert.deepStrictEqual(press(null), [], 'any other press');
    heard[0][1]({target: {}});
    assert.deepStrictEqual(said, [], 'a press on the page itself');
});
