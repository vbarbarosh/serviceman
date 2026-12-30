// NAME=value, with `export` before it or without
const RE_LINE = /^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/;
// A value in quotes, and a note after it
const RE_QUOTED = /^(["'])(.*)\1(?:\s+#.*)?$/;

// The variables of a text pasted whole, a line each as an env file has them; a comment, an empty
// line and anything else are left out.
//
//     env_lines_read('A=1\n# a note\nexport B="two words"')
//     // [{name: 'A', value: '1'}, {name: 'B', value: 'two words'}]
function env_lines_read(text)
{
    const out = [];
    for (const line of text.split(/\r?\n/)) {
        const found = RE_LINE.exec(line);
        if (found !== null) {
            const quoted = RE_QUOTED.exec(found[2]);
            out.push({name: found[1], value: (quoted === null) ? found[2] : quoted[2]});
        }
    }
    return out;
}

export default env_lines_read;
