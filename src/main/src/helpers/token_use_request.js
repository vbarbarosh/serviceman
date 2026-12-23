const object_from_line = require('../../../helpers/object_from_line');
const request_body_count = require('./request_body_count');
const response_body_count = require('./response_body_count');
const token_use_asked = require('./token_use_asked');
const token_use_begin = require('./token_use_begin');

// A body is looked into for what it asks up to this many bytes; a file's is only counted
const HEAD_MAX_BYTES = 64*1024;
const ERROR_MAX = 1000;

// A request made with a token, in the token's history: what it asked, how it was answered, how
// long that took and how much went each way. Neither the files it brings and takes nor the
// answers are kept, an error's words alone.
//
//     right     what it was let in with or asked for, as control_route_right says it, or null
//     refused   true for one turned away at the door
function token_use_request(app, token, req, res, right, refused)
{
    const read = request_body_count(req, HEAD_MAX_BYTES);
    const sent = response_body_count(res, HEAD_MAX_BYTES, read.listen);
    const out = token_use_begin(app, token, req, {right, more: refused ? {refused} : {}, how});
    res.once('close', function () {
        if ((res.writableFinished === false) && (out.use.cut === null)) {
            out.use.cut = 'the caller left';
        }
        out.finish();
    });
    return out;

    function how() {
        return {
            asked: token_use_asked(req.method, req.url.split('?')[0], Buffer.concat(read.head).toString('utf8')),
            status: res.headersSent ? res.statusCode : null,
            error: (res.headersSent && (res.statusCode >= 400)) ? error_said(Buffer.concat(sent.head).toString('utf8')) : null,
            in: read.bytes,
            out: sent.bytes,
        };
    }
}

// What an error's answer says was wrong: the `error` of its JSON, or its text as it stands
function error_said(text)
{
    const said = object_from_line(text);
    return (((said !== null) && (typeof said.error === 'string')) ? said.error : text).trim().slice(0, ERROR_MAX);
}

module.exports = token_use_request;
