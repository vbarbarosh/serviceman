// Names of a folder's thousands of files, all ticked, are asked about at once
const BODY_LIMIT_BYTES = 1024*1024;

const RE_CANCEL = /^\/([0-9a-f]+)\/cancel$/;
const RE_FIT = /^\/([0-9a-f]+)\/fit$/;

// The copies between disks, under whatever base the host mounts them at: what is under way,
// what of a copy is there already, a new copy, the answer to one that asks since it does not fit, a
// copy given up, all of them paused and resumed, and the list cleared of what is over. The host gives the queue (transfer_queue) and says which
// disk names there are; who may ask is the host's business.
//
//     options = {queue, tail, disk_known}
//     disk_known(name)   whether a disk of that name is one a copy may name
async function file_manager_transfers_serve(req, res, options)
{
    const url = new URL(req.url, 'http://file-manager.invalid');
    const tail = options.tail;
    const queue = options.queue;
    // GET <base>
    if (((tail === '') || (tail === '/')) && (req.method === 'GET')) {
        queue.look();
        send_json(res, 200, {items: queue.items.map(item_view), paused: queue.paused});
        return;
    }
    // POST <base> (body)
    // POST <base>/there (body)
    if (((tail === '') || (tail === '/') || (tail === '/there')) && (req.method === 'POST')) {
        let body;
        try {
            body = JSON.parse(await body_read(req, BODY_LIMIT_BYTES));
        }
        catch (error) {
            send_json(res, 400, {error: error.message});
            return;
        }
        const from = ((body === null) || (typeof body.from !== 'object') || (body.from === null)) ? {} : body.from;
        const to = ((body === null) || (typeof body.to !== 'object') || (body.to === null)) ? {} : body.to;
        const asked = (tail === '/there');
        if (asked && ((options.disk_known(from.disk) === false) || (typeof from.dir !== 'string') || (from.dir === '') || (is_names(from.names) === false))) {
            send_json(res, 400, {error: 'what is there already is asked of names of one folder of a disk: from.disk, from.dir, from.names'});
            return;
        }
        const several = (asked === false) && (from.names !== undefined);
        if (several && ((options.disk_known(from.disk) === false) || (typeof from.dir !== 'string') || (from.dir === '') || (is_names(from.names) === false))) {
            send_json(res, 400, {error: 'copies of several names come from one folder of a disk: from.disk, from.dir, from.names'});
            return;
        }
        if ((asked === false) && (several === false) && ((options.disk_known(from.disk) === false) || (typeof from.path !== 'string') || (from.path === ''))) {
            send_json(res, 400, {error: 'a copy comes from a file or a folder of a disk: from.disk, from.path'});
            return;
        }
        if ((options.disk_known(to.disk) === false) || (typeof to.dir !== 'string') || (to.dir.trim() === '')) {
            send_json(res, 400, {error: 'a copy goes into a folder of a disk: to.disk, to.dir'});
            return;
        }
        const into = {disk: to.disk, dir: to.dir.trim()};
        if (asked) {
            try {
                send_json(res, 200, await queue.there(from, into));
            }
            catch (error) {
                send_json(res, 502, {error: error.message});
            }
            return;
        }
        if ([undefined, 'over', 'keep'].includes(body.there) === false) {
            send_json(res, 400, {error: 'what is there already is written over, "over", or left as it is, "keep"'});
            return;
        }
        if (several) {
            send_json(res, 200, {items: queue.add_names(from, into, (body.there === 'keep')).map(item_view)});
            return;
        }
        send_json(res, 200, item_view(queue.add(from, into, (body.there === 'keep'))));
        return;
    }

    // POST <base>/<id>/fit
    const fit = RE_FIT.exec(tail);
    if ((fit !== null) && (req.method === 'POST')) {
        if (queue.fit(fit[1]) === false) {
            send_json(res, 404, {error: `no copy ${fit[1]} asks anything`});
            return;
        }
        send_json(res, 200, {});
        return;
    }
    // POST <base>/<id>/cancel
    const cancel = RE_CANCEL.exec(tail);
    if ((cancel !== null) && (req.method === 'POST')) {
        if (queue.cancel(cancel[1]) === false) {
            send_json(res, 404, {error: `no copy ${cancel[1]}`});
            return;
        }
        send_json(res, 200, {});
        return;
    }
    // POST <base>/clear
    if ((tail === '/clear') && (req.method === 'POST')) {
        queue.clear();
        send_json(res, 200, {});
        return;
    }
    // POST <base>/pause
    if ((tail === '/pause') && (req.method === 'POST')) {
        queue.pause();
        send_json(res, 200, {paused: queue.paused});
        return;
    }
    // POST <base>/resume
    if ((tail === '/resume') && (req.method === 'POST')) {
        queue.resume();
        send_json(res, 200, {paused: queue.paused});
        return;
    }
    send_json(res, 404, {error: `no such door: ${url.pathname}`});
}

// A copy as the page sees it: no timers, no flags of the queue's own. `ms` is how long it has
// run, its pauses aside and up to its end, on this host's clock, so a page with a clock of its
// own can still tell the rate; samples are the speed across it, [{x, y}], for its graph, and now
// what is on its way, {label, size, done}, in bytes, or with a unit, `link` or `folder`, how many
// of them there are and how many are made. still_ms is how long nothing of a copy under way has
// moved, and waits_for the disk that is to move next. A folder's size and received are of all its
// files; files and files_done count them, and left says what was not copied: {links, others,
// unread, room, names: [{path, said}]}, room those that did not fit. One in phase `asks` waits for an
// answer, short says for what (transfer_queue), and batch which copies were asked for together with
// it, one answer for all; kept is how many were there already and stayed as they were, in
// none of these counts. A size of null is a copy not weighed yet. way is how its bytes
// go: 'straight' from one disk to the other, or 'serviceman', through this host, and way_why then
// says why, in words; null before its first byte.
function item_view(item)
{
    const now = Date.now();
    const end = (item.ended_ms === null) ? now : item.ended_ms;
    const paused = (item.paused_at === null) ? 0 : end - item.paused_at;
    return {
        id: item.id,
        from: item.from,
        to: item.to,
        batch: item.batch,
        name: item.name,
        kind: item.kind,
        size: item.size,
        files: item.files,
        files_done: item.files_done,
        left: item.left,
        kept: item.kept,
        received: item.received,
        began_at: item.began_at,
        ms: (item.began_ms === null) ? 0 : Math.max(0, end - item.began_ms - item.paused_ms - paused),
        samples: item.samples,
        now: item.now,
        still_ms: (item.phase === 'copying') ? now - item.moved_at : 0,
        waits_for: item.waits_for,
        phase: item.phase,
        short: item.short,
        said: item.said,
        wait_s: item.wait_s,
        path: item.path,
        way: item.way,
        way_why: item.way_why,
    };
}

// Whether a value is names of one folder, at least one: a way through folders is no name
function is_names(value)
{
    return Array.isArray(value) && (value.length > 0) && value.every(v => (typeof v === 'string') && (v !== '') && (v.includes('/') === false));
}

// A small request body; a body above the limit is refused, not buffered
function body_read(req, limit_bytes)
{
    return new Promise(function (resolve, reject) {
        const chunks = [];
        let size = 0;
        req.on('data', function (chunk) {
            size += chunk.length;
            if (size > limit_bytes) {
                reject(new Error(`the body is above ${limit_bytes} bytes`));
                req.destroy();
                return;
            }
            chunks.push(chunk);
        });
        req.on('end', function () {
            resolve(Buffer.concat(chunks).toString('utf8'));
        });
        req.on('error', reject);
    });
}

function send_json(res, status, value)
{
    const text = JSON.stringify(value, null, 4);
    res.writeHead(status, {
        'content-type': 'application/json; charset=utf-8',
        'content-length': Buffer.byteLength(text),
        'cache-control': 'no-store',
    });
    res.end(text);
}

module.exports = file_manager_transfers_serve;
