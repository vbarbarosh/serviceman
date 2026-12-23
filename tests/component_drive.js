// A page component driven with no browser, as vue drives it: its props, its data, its computed
// values and its methods on one object, each computed value worked out anew when it is read
//
//     component    a component of the page, options API
//     props        what its parent gives it; a default of its own for the rest
//
//     emitted      what it told its parent, in order: [['saved', 'loki']]
function component_drive(component, props)
{
    const out = {
        emitted: [],
        $emit: function (name, ...args) {
            out.emitted.push([name, ...args]);
        },
    };
    for (const [name, prop] of Object.entries(component.props || {})) {
        const value = (prop === null) ? undefined : prop.default;
        out[name] = (typeof value === 'function') ? value() : value;
    }
    Object.assign(out, props);
    for (const [name, read] of Object.entries(component.computed || {})) {
        Object.defineProperty(out, name, {get: () => read.call(out)});
    }
    for (const [name, method] of Object.entries(component.methods || {})) {
        out[name] = method.bind(out);
    }
    if (component.data !== undefined) {
        Object.assign(out, component.data.call(out));
    }
    return out;
}

module.exports = component_drive;
