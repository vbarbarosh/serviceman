const {createRenderer, h, reactive} = require('vue');

// A component alive as Vue runs it, its props, its computed values, its watchers and what it does
// when it is mounted, with nothing drawn: no browser is needed, and what its template would show is
// read from it
//
//     component    a component of the page, options API
//     props        what its parent gives it; a change of one here reaches it as its parent's would
//
//     vm         the component
//     props      what it is given, to change
//     emitted    what it told its parent, in order: [['collection', 'orders']]
//     close      takes it away, as leaving the page does; once is enough
function component_live(component, props)
{
    const emitted = [];
    const given = reactive(Object.assign({}, props));
    const drawn_not = Object.assign({}, component, {
        template: undefined,
        render: () => null,
    });
    const listeners = {};
    for (const name of component.emits || []) {
        listeners[`on${name[0].toUpperCase()}${name.slice(1)}`] = function (...args) {
            emitted.push([name, ...args]);
        };
    }
    function nothing() {
        return {querySelector: () => null};
    }
    const {createApp} = createRenderer({
        createComment: nothing,
        createElement: nothing,
        createText: nothing,
        insert: nothing,
        nextSibling: () => null,
        parentNode: () => null,
        patchProp: nothing,
        remove: nothing,
        setElementText: nothing,
        setText: nothing,
    });
    const app = createApp({render: () => h(drawn_not, Object.assign({ref: 'one'}, given, listeners))});
    const vm = app.mount({}).$refs.one;
    let is_here = true;
    function close() {
        if (is_here) {
            is_here = false;
            app.unmount();
        }
    }
    return {vm, props: given, emitted, close};
}

module.exports = component_live;
