const doc_render = require('../../../helpers/doc_render');
const docs_list = require('./docs_list');
const fs = require('fs');
const github_url = require('../../../helpers/github_url');
const path = require('path');

const ROOT_DIR = path.resolve(__dirname, '..', '..', '..', '..');
const CATEGORIES = path.join(ROOT_DIR, 'src', 'main', 'public', 'categories.js');
const SECTIONS_MD = docs_list.SECTIONS_MD;

// One doc as the page's Documentation shows it, by its address under /docs: the topic of a
// section, `tokens`, cut out of docs/sections.md, or a doc README.md lists, `reference/config`.
//
//     {at, name, html, parts}   parts its headings, [{id, name}]; null when there is no such doc
//
// The address is looked for among the docs there are and is never a path to read, and the files
// are read anew each time, so a doc changed shows on the next visit.
async function doc_read(at)
{
    const sections = await fs.promises.readFile(path.join(ROOT_DIR, SECTIONS_MD), 'utf8');
    const categories = (await import(CATEGORIES)).default;
    const topics = topics_from_sections(sections, categories);
    const docs = (await docs_list()).flatMap(v => v.docs);
    const topic = topics.find(v => (v.at === at));
    if (topic !== undefined) {
        return await doc_drawn(topic, {md: SECTIONS_MD, up: 1, topics, docs});
    }
    const doc = docs.find(v => (v.at === at));
    if (doc === undefined) {
        return null;
    }
    // Its own title is left out: the page's head has its name
    const markdown = (await fs.promises.readFile(path.join(ROOT_DIR, doc.md), 'utf8')).replace(/^# .*\n/, '');
    return await doc_drawn({at, name: doc.name, markdown}, {md: doc.md, up: 0, topics, docs});
}

async function doc_drawn({at, name, markdown}, {md, up, topics, docs})
{
    const pictures = await pictures_read(markdown, md);
    const {html, parts} = doc_render(markdown, {
        href_of: v => href_in_page(v, {md, topics, docs}),
        picture_of: v => (pictures.has(v) ? pictures.get(v) : null),
        up,
        new_tab: true,
    });
    return {at, name, html, parts: parts.map(v => ({id: v.slug, name: v.text}))};
}

// Every "## Name" of docs/sections.md with the text under it: {at, slug, name, markdown}
//
//     at     the key of the section of that name in the page's categories.js, `remotes` for
//            Machines: a section renamed keeps its address
//     slug   its heading as a link in the docs has it, `#load-tests` for Load tests
function topics_from_sections(text, categories)
{
    return text.split(/^## /m).slice(1).map(function (part) {
        const name = part.slice(0, part.indexOf('\n')).trim();
        const slug = name.toLowerCase().replace(/ /g, '-');
        const category = categories.find(v => (v.name === name));
        return {at: ((category === undefined) ? slug : category.key), slug, name, markdown: part.slice(part.indexOf('\n') + 1)};
    });
}

// The .svg pictures a doc draws, by the address it writes them with
async function pictures_read(markdown, md)
{
    const out = new Map();
    for (const [, href] of markdown.matchAll(/!\[[^\]]*\]\(([^)\s]+\.svg)\)/g)) {
        out.set(href, await fs.promises.readFile(path.join(ROOT_DIR, path.posix.dirname(md), href), 'utf8'));
    }
    return out;
}

// A link of a doc as the page needs it: another doc at its address here, any other file of the
// repository on GitHub, and anything outside it as it is written
function href_in_page(href, {md, topics, docs})
{
    if (/^([a-z]+:|\/\/)/i.test(href)) {
        return href;
    }
    const [file, hash] = href.split('#');
    const repo_path = (file === '') ? md : path.posix.normalize(path.posix.join(path.posix.dirname(md), file));
    const suffix = (hash === undefined) ? '' : `#${hash}`;
    const topic = (repo_path === SECTIONS_MD) ? topics.find(v => (v.slug === hash)) : undefined;
    if (topic !== undefined) {
        return `/docs/${topic.at}`;
    }
    if (file === '') {
        return suffix;
    }
    if (repo_path === SECTIONS_MD) {
        return '/docs';
    }
    const doc = docs.find(v => (v.md === repo_path));
    return `${(doc === undefined) ? github_url(repo_path) : `/docs/${doc.at}`}${suffix}`;
}

module.exports = doc_read;
