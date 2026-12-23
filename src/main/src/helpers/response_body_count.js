// The body of an answer, counted as it is written, whoever writes it: {bytes, head}, the first
// bytes kept of an error's alone, which say what was wrong. on_end() is called as it ends.
function response_body_count(res, head_max, on_end)
{
    const out = {bytes: 0, head: []};
    const {end, write} = res;
    res.write = function (chunk) {
        count(chunk);
        return write.apply(res, arguments);
    };
    res.end = function (chunk) {
        count(chunk);
        on_end();
        return end.apply(res, arguments);
    };
    return out;

    // An answer to HEAD is told its body and sends none
    function count(chunk) {
        if (((typeof chunk !== 'string') && (ArrayBuffer.isView(chunk) === false)) || (res.req.method === 'HEAD')) {
            return;
        }
        if ((res.statusCode >= 400) && (out.bytes < head_max)) {
            out.head.push(Buffer.from(chunk).subarray(0, head_max - out.bytes));
        }
        out.bytes += Buffer.byteLength(chunk);
    }
}

module.exports = response_body_count;
