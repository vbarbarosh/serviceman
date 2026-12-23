const doc_render = require('../helpers/doc_render');
const fs = require('fs');
const github_url = require('../helpers/github_url');
const path = require('path');
const readme_list = require('../helpers/readme_list');

const GROUPS = ['Docs', 'Tutorials', 'Modules'];
const ROOT_DIR = path.resolve(__dirname, '..', '..');

// The site at vbarbarosh.github.io/serviceman, as [{path, text}] under docs/: the front page,
// and one page for every file README.md lists under Docs, Tutorials and Modules, in that
// order. The .md files stay the source; bin/build-pages writes these, tests/pages.test.js
// checks them.
function build_pages()
{
    const readme = fs.readFileSync(path.join(ROOT_DIR, 'README.md'), 'utf8');
    const groups = GROUPS.map(v => readme_list(readme, v));
    const pages = groups.flat().map(function (item) {
        const markdown = fs.readFileSync(path.join(ROOT_DIR, item.md), 'utf8');
        return {...item, html_path: html_path_from_md(item.md), markdown};
    });
    const template = fs.readFileSync(path.join(__dirname, 'page.html'), 'utf8');
    const out = pages.map(function (page) {
        const {html, title, lede, parts} = doc_render(page.markdown, {
            href_of: v => href_resolve(v, page, pages),
            picture_of: v => picture_read(v, page),
        });
        const text = template_fill(template, {
            title: `${title || page.md} · serviceman`,
            description: lede,
            root: root_prefix(page.html_path),
            nav: nav_html(groups, pages, page, parts),
            content: html,
            source: github_url(page.md),
            body_class: 'doc',
        });
        return {path: page.html_path, text};
    });
    const front = fs.readFileSync(path.join(__dirname, 'front.html'), 'utf8');
    out.unshift({path: 'index.html', text: template_fill(template, {
        title: 'serviceman: start a service on the first request, stop it when nobody visits',
        description: 'serviceman answers on the hostnames you give it, starts a docker image or a program at the first request, and stops it again when nobody visits.',
        root: '',
        nav: nav_html(groups, pages, null, []),
        content: template_fill(front, {docs: cards_html(groups[0], pages), tutorials: cards_html(groups[1], pages), modules: cards_html(groups[2], pages)}),
        source: github_url(),
        body_class: 'front',
    })});
    out.push({path: '.nojekyll', text: ''});
    return out;
}

// docs/config.md is config.html; modules/docker/README.md is modules/docker.html
function html_path_from_md(md)
{
    if (md.startsWith('docs/')) {
        return md.slice('docs/'.length).replace(/\.md$/, '.html');
    }
    if (md.endsWith('/README.md')) {
        return `${path.posix.dirname(md)}.html`;
    }
    return md.replace(/\.md$/, '.html');
}

// A link of a doc, as the site needs it: a page of the site becomes its .html beside this
// one, README.md the front page, and any other file of the repository its page on GitHub
function href_resolve(href, page, pages)
{
    if (/^([a-z]+:|#|\/\/)/i.test(href)) {
        return href;
    }
    const [file, hash] = href.split('#');
    const repo_path = path.posix.normalize(path.posix.join(path.posix.dirname(page.md), file));
    const from = path.posix.dirname(page.html_path);
    const suffix = (hash === undefined) ? '' : `#${hash}`;
    const target = pages.find(v => v.md === repo_path);
    if (target) {
        return `${path.posix.relative(from, target.html_path) || path.posix.basename(target.html_path)}${suffix}`;
    }
    if (repo_path === 'README.md') {
        return `${root_prefix(page.html_path)}index.html${suffix}`;
    }
    if (repo_path.startsWith('..')) {
        throw new Error(`${page.md}: the link ${href} leaves the repository`);
    }
    const full = path.join(ROOT_DIR, repo_path);
    if (!fs.existsSync(full)) {
        throw new Error(`${page.md}: the link ${href} names ${repo_path}, which is not there`);
    }
    const kind = fs.statSync(full).isDirectory() ? 'tree' : 'blob';
    return `${github_url(repo_path, kind)}${suffix}`;
}

// An .svg of the docs is drawn right in the page, so that it is dark on a dark one
function picture_read(href, page)
{
    if (href.endsWith('.svg') === false) {
        return null;
    }
    return fs.readFileSync(path.join(ROOT_DIR, path.dirname(page.md), href), 'utf8');
}

function nav_html(groups, pages, current, parts)
{
    const from = current ? current.html_path : 'index.html';
    return groups.map(function (group, index) {
        const items = group.map(function (item) {
            const page = pages.find(v => v.md === item.md);
            const href = path.posix.relative(path.posix.dirname(from), page.html_path);
            if (page !== current) {
                return `<li><a href="${href}">${html_escape(item.label)}</a></li>`;
            }
            const toc = parts.map(v => `<li><a href="#${v.slug}">${v.html}</a></li>`).join('');
            return `<li class="current"><a href="${href}" aria-current="page">${html_escape(item.label)}</a>${toc ? `<ul class="toc">${toc}</ul>` : ''}</li>`;
        }).join('\n');
        return `<h2>${GROUPS[index]}</h2>\n<ul>\n${items}\n</ul>`;
    }).join('\n');
}

function cards_html(group, pages)
{
    return group.map(function (item) {
        const page = pages.find(v => v.md === item.md);
        return `<a class="card" href="${page.html_path}"><strong>${html_escape(item.label)}</strong><span>${html_escape(item.about)}</span></a>`;
    }).join('\n');
}

// "../" for a page one folder down, so its links and its front page link hold
function root_prefix(html_path)
{
    return '../'.repeat(html_path.split('/').length - 1);
}

function template_fill(template, values)
{
    return template.replace(/\{\{(\w+)\}\}/g, function (all, key) {
        if (!(key in values)) {
            throw new Error(`no value for {{${key}}}`);
        }
        return values[key];
    });
}

function html_escape(text)
{
    return String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

module.exports = build_pages;
