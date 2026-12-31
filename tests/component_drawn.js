const {createRenderer, h} = require('vue');

// A page component drawn by Vue from its own template, into plain objects in place of a browser's:
// what stands on it is found there, and pressed and written in as a person does
//
//     component    a component of the page, options API
//     props        what its parent gives it, its listeners (onSaved) among them
//
//     root       what it is drawn in: {tag, props, nodes, parent}, and to look in it
//                find(tag, label), the first or null, find_all(tag), find_class(name), text()
//     event      (node, type, key) told to the node and to those around it, as an event bubbles
//     focused    the node the keys go to, or null
//     close      takes it away, as leaving the page does
function component_drawn(component, props)
{
    let focused = null;

    function node_make(tag, words) {
        const node = {tag, words, props: {}, nodes: [], parent: null};
        return Object.assign(node, node_methods(node));
    }

    // What the test asks of a node, and what the page and Vue ask of an element
    function node_methods(node) {
        return {
            find: function (tag, label) {
                return node.find_all(tag).find(v => (label === undefined) || (v.props['aria-label'] === label)) || null;
            },
            find_all: function (tag) {
                return node_all(node).filter(v => v.tag === tag);
            },
            find_class: function (name) {
                return node_all(node).filter(v => is_class(v, name));
            },
            text: function () {
                return node_all(node).map(v => v.words).join('').trim();
            },
            tagName: node.tag.toUpperCase(),
            options: [],
            addEventListener: function () {},
            closest: function (selector) {
                return is_class(node, selector.slice(1)) ? node : node.parent.closest(selector);
            },
            focus: function () {
                focused = node;
            },
            querySelector: function (selector) {
                return node.find(selector);
            },
            scrollIntoView: function () {},
        };
    }

    function node_remove(node) {
        if (node.parent !== null) {
            node.parent.nodes.splice(node.parent.nodes.indexOf(node), 1);
            node.parent = null;
        }
    }

    const {createApp} = createRenderer({
        createComment: () => node_make('', ''),
        createElement: v => node_make(v, ''),
        createText: v => node_make('', v),
        insert: function (node, parent, before) {
            node_remove(node);
            node.parent = parent;
            parent.nodes.splice(before ? parent.nodes.indexOf(before) : parent.nodes.length, 0, node);
        },
        nextSibling: v => v.parent.nodes[v.parent.nodes.indexOf(v) + 1] || null,
        parentNode: v => v.parent,
        patchProp: function (node, name, before, value) {
            node.props[name] = value;
        },
        remove: node_remove,
        setElementText: function (node, words) {
            node.nodes = [];
            node.words = words;
        },
        setText: function (node, words) {
            node.words = words;
        },
    });
    const root = node_make('', '');
    const app = createApp({render: () => h(component, props)});
    app.mount(root);

    function event(node, type, key) {
        let stopped = false;

        const told = {
            type,
            key,
            target: node,
            defaultPrevented: false,
            stopPropagation: function () {
                stopped = true;
            },
        };
        for (let at = node; (at !== null) && (stopped === false); at = at.parent) {
            const listener = at.props[`on${type[0].toUpperCase()}${type.slice(1)}`];
            if (listener) {
                listener(told);
            }
        }
    }
    return {root, event, focused: () => focused, close: () => app.unmount()};
}

// A node and all that is in it, in the order they stand
function node_all(node)
{
    return [node].concat(node.nodes.flatMap(node_all));
}

function is_class(node, name)
{
    return (node.props.class || '').split(' ').includes(name);
}

module.exports = component_drawn;
