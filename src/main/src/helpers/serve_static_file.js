const asset_stamped = require('./asset_stamped');
const fs = require('fs');
const mime_type_from_path = require('./mime_type_from_path');
const path = require('path');
const render_error_page = require('./render_error_page');

// The files of the control page and its skins, served from the folders they live in — the one
// thing serviceman serves from disk
async function serve_static_file(app, service, req, res, prefix)
{
    const mount = (prefix === undefined) ? '' : prefix;
    if ((req.method !== 'GET') && (req.method !== 'HEAD')) {
        render_error_page(res, 405, 'Only GET is served here', `${service.name} is a folder of files`);
        return;
    }
    const pathname = pathname_from_url(req.url);
    if (pathname === null) {
        render_error_page(res, 400, 'The address cannot be read', req.url);
        return;
    }
    const target = path.resolve(service.root, `.${pathname}`);
    if ((target !== service.root) && (target.startsWith(`${service.root}${path.sep}`) === false)) {
        render_error_page(res, 403, 'Outside the folder of this service', pathname);
        return;
    }
    const found = await stat_or_null(target);
    if ((found !== null) && found.isDirectory()) {
        if (pathname.endsWith('/') === false) {
            // The address as it was asked for, still encoded, with one leading slash: decoded,
            // `/%2F%2Fevil.example%2F..%2Fvendor` resolves inside the folder but reads as another
            // host in a Location line
            const asked = String(req.url).split('?')[0].replace(/^\/+/, '/');
            res.writeHead(301, {location: `${mount}${asked}/`});
            res.end();
            return;
        }
        await send_file(res, path.join(target, 'index.html'), req, folders_of(service));
        return;
    }
    if (found === null) {
        // A page that keeps what you are looking at in the address answers to every address it
        // wrote: /services/foo is that page again, so a reload lands where it left off. Only an
        // address that names a file is allowed to be missing, or a mistyped script would come
        // back as HTML and fail somewhere else entirely.
        if ((service.one_page === true) && (path.extname(pathname) === '')) {
            await send_file(res, path.join(service.root, 'index.html'), req, folders_of(service));
            return;
        }

        // serviceman's own page has a Home to go to; what a service has at / is its own business
        render_error_page(res, 404, 'No such page', pathname, {home: (service.home === true)});
        return;
    }
    await send_file(res, target, req, folders_of(service));
}

// The control page is served fresh: every address it imports carries the stamp of the folder it
// is in, so a file that changed is a file the browser has to ask for again. These are the folders
// it imports from, by how the import begins: the file's own, and those its site names. A folder a
// service serves is that service's own business, and is left alone: null.
function folders_of(service)
{
    return (service.fresh === true) ? Object.assign({'./': service.root}, service.imports) : null;
}

function pathname_from_url(url)
{
    try {
        return decodeURIComponent(new URL(url, 'http://serviceman.invalid').pathname);
    }
    catch {
        return null;
    }
}

async function stat_or_null(target)
{
    try {
        return await fs.promises.stat(target);
    }
    catch {
        return null;
    }
}

// `folders` are for the folder serviceman serves as itself — the control page. A browser that
// keeps an old copy of it shows an old page: the same buttons, the same fields, none of the new
// ones, and nothing on screen says why. A page a service serves is that service's business.
async function send_file(res, file_path, req, folders)
{
    const found = await stat_or_null(file_path);
    if ((found === null) || (found.isFile() === false)) {
        render_error_page(res, 404, 'No such page', path.basename(file_path));
        return;
    }
    if ((folders !== null) && /\.(js|html)$/.test(file_path)) {
        await send_stamped(res, file_path, req.method, folders);
        return;
    }

    // Told nothing, a browser shows the copy it has for as long as it sees fit, days after a new
    // version came. It asks each time instead, and one that has this very file is told so
    const etag = `"${found.ino}-${found.size}-${found.mtimeMs}"`;
    const headers = Object.assign({
        'content-type': mime_type_from_path(file_path),
        'last-modified': found.mtime.toUTCString(),
        'cache-control': 'no-cache',
        etag,
    }, page_headers(file_path));
    if (req.headers['if-none-match'] === etag) {
        res.writeHead(304, headers);
        res.end();
        return;
    }
    res.writeHead(200, Object.assign({'content-length': found.size}, headers));
    if ((req.method === 'HEAD') || (found.size === 0)) {
        res.end();
        return;
    }
    await new Promise(function (resolve) {
        // Told where it ends, the answer is over with the last byte. One more read to find that
        // out is the time a visitor who has it all needs to hang up, as if before the answer
        const stream = fs.createReadStream(file_path, {end: found.size - 1});
        stream.on('error', function () {
            res.destroy();
            resolve();
        });
        res.once('close', resolve);
        stream.pipe(res);
    });
}

// A page and its modules, with a stamp written into every address they pull in
async function send_stamped(res, file_path, method, folders)
{
    const text = asset_stamped(await fs.promises.readFile(file_path, 'utf8'), folders);
    res.writeHead(200, Object.assign({
        'content-type': mime_type_from_path(file_path),
        'content-length': Buffer.byteLength(text),
        'cache-control': 'no-cache',
    }, page_headers(file_path)));
    res.end((method === 'HEAD') ? undefined : text);
}

// A page served here is nobody's to frame: a file on a machine's own name is same-site with
// the control page, and a frame of it is a frame of the owner's
function page_headers(file_path)
{
    return /\.html$/.test(file_path) ? {'content-security-policy': 'frame-ancestors \'none\''} : {};
}

module.exports = serve_static_file;
