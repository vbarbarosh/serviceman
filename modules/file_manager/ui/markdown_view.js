import {h} from 'vue';

// What a Markdown file may draw, and what of it is gone with everything in it. Any other tag is its
// words alone
const TAGS = new Set(['b', 'blockquote', 'br', 'caption', 'code', 'dd', 'del', 'details', 'div', 'dl', 'dt', 'em', 'figcaption', 'figure', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'hr', 'i', 'ins', 'kbd', 'li', 'mark', 'ol', 'p', 'pre', 's', 'samp', 'small', 'span', 'strong', 'sub', 'summary', 'sup', 'table', 'tbody', 'td', 'tfoot', 'th', 'thead', 'tr', 'u', 'ul', 'var']);
const TAGS_GONE = new Set(['audio', 'base', 'canvas', 'embed', 'head', 'iframe', 'link', 'math', 'meta', 'noscript', 'object', 'script', 'select', 'style', 'svg', 'template', 'textarea', 'title', 'video']);

// The attributes kept, each only when it is written so
const RE_ATTRIBUTES = {
    align: /^(?:left|right|center|justify)$/i,
    colspan: /^\d{1,3}$/,
    height: /^\d{1,4}%?$/,
    open: /^/,
    rowspan: /^\d{1,3}$/,
    start: /^\d{1,9}$/,
    title: /^/,
    width: /^\d{1,4}%?$/,
};

// The header a file may begin with, `name: value` lines between two ---
const RE_HEADER = /^\uFEFF?---[ \t]*\r?\n([^]*?)\r?\n---[ \t]*(?:\r?\n|$)/;
const RE_HEADER_LINE = /^([\p{L}\p{N}_][\p{L}\p{N}_ .-]*):(?:[ \t]+(.*))?$/u;

// A name no machine has: the disk's own paths are read as addresses under it
const DISK_HOST = 'disk.invalid';

// A Markdown file as it reads: headings, lists, tables, the pictures beside it. The file may come
// from anywhere, and the page it is shown on may do all its owner can: nothing of the file's HTML is
// put on the page. Each element is made anew, of the kinds in TAGS alone, with the attributes of
// RE_ATTRIBUTES alone; a link leads to a file of the disk or to another site, and nowhere else. A
// picture of another site is a link to it: fetched, it would tell that site the file was opened.
//
//     text          the file's text
//     path          where the file is on its disk: its links and pictures are told from there
//     file_url      (path) => where a file of the disk opens in a tab
//     picture_url   (path) => where its bytes are
//
// Emits: open(path), a click on a link to another file or folder of the disk
const markdown_view = {
    props: {
        text: {type: String, required: true},
        path: {type: String, required: true},
        file_url: {type: Function, required: true},
        picture_url: {type: Function, required: true},
    },
    emits: ['open'],
    data: function () {
        return {
            // The library that reads Markdown, loaded with the first file shown so; or why it was not
            marked: null,
            trouble: '',
        };
    },
    computed: {
        // The file as the library and then the browser read it, on no page yet: {header: [{name,
        // nodes}], nodes, trouble}, trouble for one they choke on, quotes twenty thousand deep
        read: function () {
            if (this.marked === null) {
                return {header: [], nodes: [], trouble: this.trouble};
            }
            try {
                const {header, text} = header_from_text(this.text);
                return {
                    header: header.map(v => ({name: v.name, nodes: nodes_from_html(this.marked.parseInline(v.value))})),
                    nodes: nodes_from_html(this.marked.parse(text)),
                    trouble: '',
                };
            }
            catch (error) {
                return {header: [], nodes: [], trouble: error.message.split('\n')[0]};
            }
        },
    },
    methods: {
        // A key held, or another button, keeps what a link does
        click_link: function (event, place) {
            if (event.ctrlKey || event.metaKey || event.shiftKey || (event.button !== 0)) {
                return;
            }
            event.preventDefault();
            if (place.path === this.path) {
                this.heading_show(place.hash);
                return;
            }
            this.$emit('open', place.path);
        },
        // A place in this file, named as GitHub names a heading's: "Getting started" is
        // #getting-started, and the second one of a name #getting-started-1
        heading_show: function (name) {
            const count_by_slug = new Map();
            for (const heading of this.$el.querySelectorAll('h1, h2, h3, h4, h5, h6')) {
                const slug = slug_from_text(heading.textContent);
                const count = count_by_slug.get(slug) || 0;
                count_by_slug.set(slug, count + 1);
                if (((count === 0) ? slug : `${slug}-${count}`) === name.toLowerCase()) {
                    heading.scrollIntoView({block: 'start'});
                    return;
                }
            }
        },
    },
    created: async function () {
        try {
            this.marked = (await import('marked')).marked;
        }
        catch (error) {
            this.trouble = error.message;
        }
    },
    render: function () {
        const {header, nodes, trouble} = this.read;
        if (trouble !== '') {
            return h('div', {class: 'card fm-editor-msg bad'}, `It cannot be shown as it reads: ${trouble}`);
        }
        const vnodes = vnodes_from_dom(nodes, this);
        if (header.length > 0) {
            const rows = header.map(v => h('tr', [h('th', v.name), h('td', vnodes_from_dom(v.nodes, this))]));
            vnodes.unshift(h('table', {class: 'fm-doc-header'}, [h('tbody', rows)]));
        }
        return h('div', {class: 'card fm-doc'}, vnodes);
    },
};

// {header: [{name, value}], text}: the file's header apart from the rest. Lines that are no `name:
// value` are no header: the file begins with a rule, and is all text
function header_from_text(text)
{
    const match = RE_HEADER.exec(text);
    const lines = (match === null) ? [] : match[1].split(/\r?\n/).filter(v => (v.trim() !== '')).map(v => RE_HEADER_LINE.exec(v));
    if ((lines.length === 0) || lines.includes(null)) {
        return {header: [], text};
    }
    return {header: lines.map(v => ({name: v[1], value: v[2] || ''})), text: text.slice(match[0].length)};
}

// Read into a page of its own that nobody sees: nothing in it runs or is fetched
function nodes_from_html(html)
{
    return Array.from(new DOMParser().parseFromString(html, 'text/html').body.childNodes);
}

function vnodes_from_dom(nodes, view)
{
    const out = [];
    for (const node of nodes) {
        if (node.nodeType === 3) {
            out.push(node.nodeValue);
        }
        else if (node.nodeType === 1) {
            out.push(...vnodes_from_element(node, view));
        }
    }
    return out;
}

function vnodes_from_element(element, view)
{
    const name = element.localName;
    if (TAGS_GONE.has(name)) {
        return [];
    }
    if (name === 'img') {
        return vnodes_from_picture(element, view);
    }

    // The box of a task in a list, which the file ticks and nobody else
    if (name === 'input') {
        return (element.getAttribute('type') === 'checkbox') ? [h('input', {type: 'checkbox', disabled: true, checked: (element.getAttribute('checked') !== null)})] : [];
    }
    const children = vnodes_from_dom(element.childNodes, view);
    if (name === 'a') {
        const place = place_from_link(element.getAttribute('href'), view.path);
        return [(place === null) ? h('span', children) : h('a', link_attributes(place, view, attributes_of(element)), children)];
    }
    if (TAGS.has(name)) {
        return [h(name, attributes_of(element), children)];
    }

    // Any other tag: between paragraphs its words are a block of their own, within one they go on
    // with the line
    const is_block = ['body', 'blockquote', 'details', 'div', 'li'].includes(element.parentNode.localName);
    if (is_block && children.every(v => ((typeof v === 'string') && (v.trim() === '')))) {
        return [];
    }
    return is_block ? [h('div', children)] : children;
}

function vnodes_from_picture(element, view)
{
    const src = element.getAttribute('src') || '';
    const alt = element.getAttribute('alt') || '';
    const place = place_from_link(src, view.path);
    if (src.startsWith('data:image/') || ((place !== null) && (place.path !== undefined))) {
        const address = src.startsWith('data:image/') ? src : view.picture_url(place.path);
        return [h('img', Object.assign(attributes_of(element), {src: address, alt}))];
    }
    if ((place === null) || (element.closest('a') !== null)) {
        return [alt];
    }
    return [h('a', link_attributes(place, view, attributes_of(element)), alt || place.url)];
}

function link_attributes(place, view, attributes)
{
    if (place.url !== undefined) {
        return Object.assign(attributes, {href: place.url, target: '_blank', rel: 'noopener noreferrer'});
    }
    return Object.assign(attributes, {href: view.file_url(place.path), target: '_blank', rel: 'noreferrer', onClick: v => view.click_link(v, place)});
}

function attributes_of(element)
{
    const out = {};
    for (const [name, pattern] of Object.entries(RE_ATTRIBUTES)) {
        const value = element.getAttribute(name);
        if ((value !== null) && pattern.test(value)) {
            out[name] = value;
        }
    }
    return out;
}

// Where a link written in a file leads: {path, hash}, a file of the same disk, told from the file's
// own path; {url}, another site or an e-mail; null for anything else, a script's address among them
function place_from_link(link, path)
{
    if (link === null) {
        return null;
    }
    try {
        const url = new URL(link, `http://${DISK_HOST}${path.split('/').map(encodeURIComponent).join('/')}`);
        if (url.host === DISK_HOST) {
            return {path: decodeURIComponent(url.pathname), hash: decodeURIComponent(url.hash.slice(1))};
        }
        return ['http:', 'https:', 'mailto:'].includes(url.protocol) ? {url: url.href} : null;
    }
    catch {
        return null;
    }
}

// GitHub's names of headings: lowercase, punctuation dropped, spaces to hyphens
function slug_from_text(text)
{
    return text.toLowerCase().trim().replace(/[^\p{L}\p{N}\s_-]/gu, '').replace(/\s/g, '-');
}

export default markdown_view;
