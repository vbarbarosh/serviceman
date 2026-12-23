// The docs README.md lists under a heading, in its order: "- [Overview](docs/overview.md) —
// what serviceman is…" under "## <heading>" as {label, md, about}, lines indented below an item
// continuing its words
function readme_list(readme, heading)
{
    const out = [];
    const lines = readme.split('\n');
    const start = lines.indexOf(`## ${heading}`);
    if (start === -1) {
        throw new Error(`README.md has no "## ${heading}"`);
    }
    for (let i = start + 1; (i < lines.length) && !lines[i].startsWith('## '); i++) {
        const match = lines[i].match(/^- \[(.+?)\]\(([^)]+\.md)\)\s*[—-]\s*(.*)$/);
        if (match) {
            out.push({label: match[1], md: match[2], about: match[3]});
        }
        else if (out.length && /^\s+\S/.test(lines[i])) {
            out[out.length - 1].about += ` ${lines[i].trim()}`;
        }
    }
    return out;
}

module.exports = readme_list;
