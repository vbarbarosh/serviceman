const fs = require('fs');
const path = require('path');

const PUBLIC = path.join(__dirname, '..', 'src', 'main', 'public');

// A component of a page file, which only a browser can import whole: the file's code, given what it
// imports, but for what only the page's import map finds
//
//     file   serviceman.js
//     name   service_page, a component of it whether it is exported or not
async function component_from_file(file, name)
{
    const text = fs.readFileSync(path.join(PUBLIC, file), 'utf8');
    const names = [];
    const values = [];
    for (const [, imported, from] of text.matchAll(/^import (\w+) from '([^']+)';$/gm)) {
        names.push(imported);
        values.push(await import(path.join(PUBLIC, from)).then(v => v.default, () => undefined));
    }
    const code = text.replace(/^import .*$/gm, '').replace(/^(const page = createApp|export default )/m, `return ${name};\n// $1`);
    return new Function(...names, `'use strict';\n${code}`)(...values);
}

module.exports = component_from_file;
