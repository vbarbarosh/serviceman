// The tag or the words that stand next in a page: a closing slash, its name, its attributes, or words
const RE_NEXT = /<(\/?)([a-z][a-z0-9]*)((?:\s+[^\s=>/]+(?:="[^"]*")?)*)\s*\/?>|((?:(?!<\/?[a-z])[^])+)/gi;
const RE_ATTRIBUTE = /([^\s=]+)(?:="([^"]*)")?/g;

// The tags with nothing in them; `part` is none of HTML's, and stands here for one nobody knows
const EMPTY = new Set(['br', 'hr', 'img', 'input', 'part']);
const CHARACTERS = {'amp': '&', 'lt': '<', 'gt': '>', 'quot': '"', '#39': '\''};

// As much of a browser's reader of HTML as the tests of a Markdown file need: the elements of a page
// that closes what it opens, as the library that reads Markdown writes it, from its body down
function dom_from_html(html)
{
    const body = element_make('body', '', undefined);

    let at = body;

    for (const [, closing, name, attributes, words] of html.matchAll(RE_NEXT)) {
        if (words !== undefined) {
            at.childNodes.push({nodeType: 3, nodeValue: characters_read(words)});
        }
        else if (closing === '') {
            const element = element_make(name, attributes, at);
            at.childNodes.push(element);
            at = EMPTY.has(name) ? at : element;
        }
        else {
            while ((at !== body) && (at.localName !== name)) {
                at = at.parentNode;
            }
            at = (at === body) ? body : at.parentNode;
        }
    }
    return body;
}

function element_make(name, attributes, parent)
{
    const value_by_name = new Map(Array.from(attributes.matchAll(RE_ATTRIBUTE), v => [v[1], characters_read(v[2] || '')]));
    return {
        nodeType: 1,
        localName: name,
        parentNode: parent,
        childNodes: [],
        getAttribute: function (key) {
            return value_by_name.has(key) ? value_by_name.get(key) : null;
        },
        closest: function (wanted) {
            if (name === wanted) {
                return this;
            }
            return (parent === undefined) ? null : parent.closest(wanted);
        },
    };
}

function characters_read(text)
{
    return text.replace(/&(amp|lt|gt|quot|#39);/g, (whole, name) => CHARACTERS[name]);
}

module.exports = dom_from_html;
