// The body of a request, counted as whoever answers it reads it, with its first bytes kept:
// {bytes, head, listen}, the first two growing as it is read. Listened for from the start it
// would flow before anybody is ready for it, so this listens from the moment the first one does.
// One turned away before anybody read what it brought is listened for with listen(), as the
// answer ends: node drops what is left of it then, and nobody else wants it.
function request_body_count(req, head_max)
{
    let is_heard = false;

    const out = {bytes: 0, head: [], listen};
    req.on('newListener', function (name) {
        if (name === 'data') {
            listen();
        }
    });
    return out;

    function listen() {
        if (is_heard === false) {
            is_heard = true;
            req.on('data', count);
        }
    }

    function count(chunk) {
        if (out.bytes < head_max) {
            out.head.push(chunk.subarray(0, head_max - out.bytes));
        }
        out.bytes += chunk.length;
    }
}

module.exports = request_body_count;
