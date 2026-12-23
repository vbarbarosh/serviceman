const fs = require('fs');
const path = require('path');
const readme_list = require('../../../helpers/readme_list');

const README = path.resolve(__dirname, '..', '..', '..', '..', 'README.md');
// README.md's lists of docs, as Documentation names them, and where each is under /docs
const GROUPS = [
    {heading: 'Docs', name: 'Reference', at: 'reference'},
    {heading: 'Tutorials', name: 'Tutorials', at: 'tutorials'},
    {heading: 'Modules', name: 'Modules', at: 'modules'},
];
// Its topics are pages of their own there (doc_read)
const SECTIONS_MD = 'docs/sections.md';

// The docs README.md lists, as the page's Documentation shows them, in its order:
//
//     [{name, docs: [{at, name, says, md}]}]   at its address under /docs, 'reference/config';
//                                              says its line, with no full stop; md the file it
//                                              is read from
async function docs_list()
{
    const readme = await fs.promises.readFile(README, 'utf8');
    return GROUPS.map(function (group) {
        const listed = readme_list(readme, group.heading).filter(v => (v.md !== SECTIONS_MD));
        return {name: group.name, docs: listed.map(v => ({at: `${group.at}/${word_from_md(v.md)}`, name: v.label, says: sentence_from_about(v.about), md: v.md}))};
    });
}

// README.md goes on from the name with a small letter, "Config — every field of…"; here the line
// stands alone. A name keeps its own letters: serviceman-mcp
function sentence_from_about(about)
{
    return about.replace(/^[a-z]+(?=[ ,])/, v => `${v[0].toUpperCase()}${v.slice(1)}`);
}

// docs/config.md is config, modules/docker/README.md is docker
function word_from_md(md)
{
    return path.posix.basename(md.replace(/(\/README)?\.md$/, ''));
}

docs_list.SECTIONS_MD = SECTIONS_MD;

module.exports = docs_list;
