// A browser's clipboard for a page drawn with no browser (component_drawn), until the test ends: `write`
// gets what is copied, and throws to refuse it. Refused, the page's old way of copying does nothing either.
function clipboard_stand_in(t, write)
{
    const before = [Object.getOwnPropertyDescriptor(globalThis, 'navigator'), globalThis.window, globalThis.document];
    const box = {setAttribute: function () {}, select: function () {}, remove: function () {}};
    Object.defineProperty(globalThis, 'navigator', {value: {clipboard: {writeText: write}}, configurable: true});
    globalThis.window = {isSecureContext: true};
    globalThis.document = {createElement: () => box, body: {appendChild: function () {}}, execCommand: () => false};
    t.after(function () {
        Object.defineProperty(globalThis, 'navigator', before[0]);
        [globalThis.window, globalThis.document] = before.slice(1);
    });
}

module.exports = clipboard_stand_in;
