const marked = require('marked');

// A doc's markdown as the HTML of a page: {html, title, lede, parts}. title is its first
// heading, lede its first paragraph, parts its second level of headings, [{slug, html, text}],
// for a list of contents. The site in docs/ and the page's Documentation are both drawn by it.
//
//     href_of      the address the page needs for a link or a picture written as `href`
//     picture_of   the text of an .svg drawn right in the page, so its colours are the page's;
//                  null for one shown from its address
//     up           how many levels up each heading goes, for a part cut out of a longer doc
//     new_tab      whether a link to another site opens in a tab of its own
function doc_render(markdown, {href_of, picture_of, up = 0, new_tab = false})
{
    let title = null;
    let lede = '';
    const parts = [];
    const slugs = new Map();
    const renderer = {
        heading({tokens, depth: written}) {
            const depth = Math.max(1, written - up);
            const inner = this.parser.parseInline(tokens);
            const slug = slug_unique(slugs, slug_from_text(html_text(inner)));
            if ((depth === 1) && (title === null)) {
                title = html_text(inner);
            }
            if (depth === 2) {
                parts.push({slug, html: inner, text: html_text(inner)});
            }
            return `<h${depth} id="${slug}"><a class="anchor" href="#${slug}" aria-hidden="true" tabindex="-1">#</a>${inner}</h${depth}>\n`;
        },
        paragraph({tokens}) {
            const inner = this.parser.parseInline(tokens);
            if (!lede) {
                lede = html_text(inner).replace(/\s+/g, ' ').trim();
            }
            return `<p>${inner}</p>\n`;
        },
        link({href, title: link_title, tokens}) {
            const inner = this.parser.parseInline(tokens);
            const title_attr = link_title ? ` title="${html_escape(link_title)}"` : '';
            const address = href_of(href);
            const tab_attrs = (new_tab && /^([a-z]+:|\/\/)/i.test(address)) ? ' target="_blank" rel="noopener"' : '';
            return `<a href="${html_escape(address)}"${title_attr}${tab_attrs}>${inner}</a>`;
        },
        image({href, title: image_title, text}) {
            const drawn = picture_of(href);
            if (drawn !== null) {
                return `<span class="picture">${drawn.trim().replace('<svg ', `<svg role="img" aria-label="${html_escape(text)}" `)}</span>`;
            }
            const title_attr = image_title ? ` title="${html_escape(image_title)}"` : '';
            return `<img src="${html_escape(href_of(href))}" alt="${html_escape(text)}"${title_attr}>`;
        },
        table(token) {
            return `<div class="table-wrap">${marked.Renderer.prototype.table.call(this, token)}</div>\n`;
        },
    };
    const html = new marked.Marked({gfm: true, renderer}).parse(markdown);
    return {html, title, lede, parts};
}

// GitHub's anchors: lowercase, punctuation dropped, spaces to hyphens
function slug_from_text(text)
{
    return text.toLowerCase().trim().replace(/[^\p{L}\p{N}\s_-]/gu, '').replace(/\s/g, '-');
}

function slug_unique(slugs, slug)
{
    const n = slugs.get(slug) || 0;
    slugs.set(slug, n + 1);
    return (n === 0) ? slug : `${slug}-${n}`;
}

function html_text(html)
{
    return html.replace(/<[^>]*>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, '\'').replace(/&amp;/g, '&');
}

function html_escape(text)
{
    return String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

module.exports = doc_render;
