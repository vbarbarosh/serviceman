const token_use_begin = require('./token_use_begin');

// A terminal joined with a token, over a WebSocket, in the token's history: which one, how long
// it was held, and how many bytes were typed and shown. What it showed and what was entered in it
// is kept beside (terminal_record_begin). Whoever opens it says so in `use`, its `status` 101, or
// its `error`.
//
//     about   {term, remote, refused}: the terminal and its machine, null when not known, and
//             why it was refused, or null
function token_use_shell(app, token, req, socket, about)
{
    const [read0, written0] = [socket.bytesRead, socket.bytesWritten];
    const more = {upgrade: 'websocket', asked: (about.term === null) ? null : {term: about.term}};
    if (about.refused !== null) {
        Object.assign(more, {refused: true, error: about.refused});
    }
    const out = token_use_begin(app, token, req, {right: {right: 'terminals', fenced: 'terminals_fenced', remote: about.remote}, more, how});
    socket.once('close', out.finish);
    return out;

    function how() {
        return {in: socket.bytesRead - read0, out: socket.bytesWritten - written0};
    }
}

module.exports = token_use_shell;
