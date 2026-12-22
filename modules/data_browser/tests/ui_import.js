const node_module = require('module');
const path = require('path');
const url = require('url');

const PUBLIC = path.join(__dirname, '..', '..', '..', 'src', 'main', 'public');
const UI = path.join(__dirname, '..', 'ui');

// The page half imports the host's helpers from its own base, '../../format_bytes.js', which a
// browser reads at the page's root: here, from serviceman's page
node_module.registerHooks({
    resolve: function (specifier, context, next) {
        if (specifier.startsWith('../../') && (context.parentURL !== undefined) && context.parentURL.startsWith(url.pathToFileURL(UI).href)) {
            return next(url.pathToFileURL(host_file(specifier)).href, context);
        }
        return next(specifier, context);
    },
});

// A file of the page half, or one of the host's as that half names it
//
//     await ui_import('data_row.js')
//     await ui_import('../../page_under.js')
async function ui_import(name)
{
    const file = name.startsWith('../../') ? host_file(name) : path.join(UI, name);
    return (await import(url.pathToFileURL(file).href)).default;
}

function host_file(name)
{
    return path.join(PUBLIC, name.slice('../../'.length));
}

module.exports = ui_import;
