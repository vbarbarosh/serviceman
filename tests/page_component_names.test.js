const assert = require('assert');
const fs = require('fs');
const node_module = require('module');
const path = require('path');
const test = require('node:test');
const url = require('url');

const ROOT = path.join(__dirname, '..');
const PUBLIC = path.join(ROOT, 'src', 'main', 'public');
const MODULES = path.join(ROOT, 'modules');

// The page's imports as its import map and its server give them: vue, a module's files by its
// name, the page's own files from a module's '../../'; the terminal's and the editor's
// libraries draw in a browser alone, and stand empty here
const BROWSER_ONLY = 'data:text/javascript,export class Terminal {} export class FitAddon {} export default {};';
node_module.registerHooks({
    resolve: function (specifier, context, next) {
        if (['xterm', 'xterm-addon-fit', 'codemirror'].includes(specifier)) {
            return {url: BROWSER_ONLY, shortCircuit: true};
        }
        const parent = (context.parentURL === undefined) ? '' : url.fileURLToPath(context.parentURL);
        if (specifier.startsWith('../../') && parent.startsWith(MODULES + path.sep)) {
            return next(url.pathToFileURL(path.join(PUBLIC, specifier.slice('../../'.length))).href, context);
        }
        const slash = specifier.indexOf('/');
        if ((slash > 0) && fs.existsSync(path.join(MODULES, specifier.slice(0, slash), 'ui'))) {
            return next(url.pathToFileURL(path.join(MODULES, specifier.slice(0, slash), 'ui', specifier.slice(slash + 1))).href, context);
        }
        return next(specifier, context);
    },
});

// Every component the page's files hold, by where it was found: each file's exports and the
// components each of those uses
function components_of(exports, where, out)
{
    for (const [name, value] of Object.entries(exports)) {
        component_walk(value, (name === 'default') ? where : `${where}:${name}`, out);
    }
    return out;
}

function component_walk(value, where, out)
{
    if ((value === null) || (typeof value !== 'object') || out.has(value)) {
        return;
    }
    if ((value.template === undefined) && (value.props === undefined) && (value.methods === undefined)) {
        return;
    }
    out.set(value, where);
    for (const [name, component] of Object.entries(value.components || {})) {
        component_walk(component, `${where} > ${name}`, out);
    }
}

// The names a component's template reads, by where each is declared; data is read from what
// data() gives back, its `this` answering undefined to everything
function names_of(component)
{
    const out = {
        props: Array.isArray(component.props) ? component.props : Object.keys(component.props || {}),
        methods: Object.keys(component.methods || {}),
        computed: Object.keys(component.computed || {}),
        data: [],
    };
    if (typeof component.data === 'function') {
        try {
            out.data = Object.keys(component.data.call(new Proxy({}, {get: () => undefined})) || {});
        }
        catch {
            out.data = [];
        }
    }
    return out;
}

// Vue's production build says nothing of a name declared twice: the template and `this` get
// one of them (data over props over the methods and the computed parts), and the other is
// never reached. A button whose method is named as a prop calls the prop.
test('no component of the page declares a name twice', async function (t) {
    t.mock.method(console, 'warn', function () {});
    const kept = {};
    const page_globals = {
        window: globalThis,
        document: {addEventListener: function () {}, body: {append: function () {}}, documentElement: {dataset: {}, style: {setProperty: function () {}}}, querySelector: () => null, createElement: () => ({style: {}, remove: function () {}})},
        localStorage: {getItem: () => null, setItem: function () {}},
        matchMedia: () => ({matches: false, addEventListener: function () {}}),
        addEventListener: function () {},
        removeEventListener: function () {},
    };
    for (const [name, value] of Object.entries(page_globals)) {
        kept[name] = Object.getOwnPropertyDescriptor(globalThis, name);
        globalThis[name] = value;
    }
    t.after(function () {
        for (const [name, descriptor] of Object.entries(kept)) {
            if (descriptor === undefined) {
                delete globalThis[name];
            }
            else {
                Object.defineProperty(globalThis, name, descriptor);
            }
        }
    });

    const files = fs.readdirSync(PUBLIC).filter(v => v.endsWith('.js')).map(v => path.join(PUBLIC, v));
    for (const name of fs.readdirSync(MODULES)) {
        const ui = path.join(MODULES, name, 'ui');
        if (fs.existsSync(ui)) {
            files.push(...fs.readdirSync(ui).filter(v => v.endsWith('.js')).map(v => path.join(ui, v)));
        }
    }
    const components = new Map();
    for (const file of files) {
        components_of(await import(file), path.relative(ROOT, file), components);
    }
    assert.ok(components.size > 50, `${components.size} components found: the page's files did not load`);

    const twice = [];
    for (const [component, where] of components) {
        const names = names_of(component);
        for (const kind of ['data', 'methods', 'computed']) {
            for (const name of names[kind].filter(v => names.props.includes(v))) {
                twice.push(`${where}: "${name}" is a prop and in ${kind}`);
            }
        }
        for (const name of names.methods.filter(v => names.computed.includes(v) || names.data.includes(v))) {
            twice.push(`${where}: "${name}" is a method and in ${names.computed.includes(name) ? 'computed' : 'data'}`);
        }
        for (const name of names.computed.filter(v => names.data.includes(v))) {
            twice.push(`${where}: "${name}" is computed and in data`);
        }
    }
    assert.deepStrictEqual(twice, []);
});
