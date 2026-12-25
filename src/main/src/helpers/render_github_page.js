const html_escape = require('./html_escape');
const render_page = require('./render_page');

const WRITTEN_BY = '<!-- Written by serviceman: the repository has no index.html at its top -->';

const LIST_CSS = `
/* A long list starts under the light-or-dark switch, not beneath it */
main {
    margin: 3.75rem 0 1.5rem;
}
main a {
    color: var(--accent);
}
.pages {
    margin: 1.1rem 0 0;
    padding: 0;
    list-style: none;
}
.pages li + li {
    margin-top: .5rem;
}
.pages a {
    display: block;
    padding: .55rem .8rem;
    border: 1px solid var(--line);
    border-radius: 10px;
    color: var(--fg);
    text-decoration: none;
    overflow-wrap: anywhere;
    transition: background .12s ease, border-color .12s ease;
}
.pages a:hover {
    background: var(--hover);
    border-color: var(--accent);
}
.pages b,
.pages span {
    display: block;
}
.pages span {
    color: var(--muted);
    font-size: 13px;
}
`;

// The index.html an app made of a repository gets when the repository has none at its top: on to
// its page at once when there is one, a list of them when there are more. A link names its file
// whole, arcade/snake/index.html, relative to this one: it opens at every address the app has, on a
// path of a shared name too. The folder alone would go round for ever at an address the app does
// not have, which is answered with this page again.
//
//     github  {name, address, folder}, as github_zip_items has it
//     pages   their paths, from the app's top
function render_github_page(github, pages)
{
    if (pages.length === 1) {
        const href = href_of(pages[0]);
        return `<!doctype html>
${WRITTEN_BY}
<html lang="en">
<meta charset="utf-8">
<meta http-equiv="refresh" content="0; url=${href}">
<title>${html_escape(name_of(pages[0]))}</title>
<a href="${href}">${html_escape(name_of(pages[0]))}</a>
`;
    }
    const title = (github.folder === '') ? github.name : `${github.name}/${github.folder}`;
    const items = pages.map(v => `<li><a href="${href_of(v)}"><b>${html_escape(name_of(v))}</b><span>${html_escape(v)}</span></a></li>`);
    const body = `${WRITTEN_BY}
<h1>${html_escape(title)}</h1>
<p>${pages.length} pages, as they are on <a href="${html_escape(github.address)}">GitHub</a></p>
<ul class="pages">
${items.join('\n')}
</ul>`;
    return render_page({title, body, css: LIST_CSS, script: ''});
}

function href_of(page)
{
    return page.split('/').map(v => encodeURIComponent(v)).join('/');
}

// What a page is called: its folder, arcade/snake/index.html is snake, or its file, about.html is about
function name_of(page)
{
    return page.replace(/\/index\.html$/, '').split('/').pop().replace(/\.html?$/i, '');
}

module.exports = render_github_page;
