// Where a forward shows up on serviceman itself, as a person types it: `3100` is a port on its
// loopback, `sockets/loki.sock` a socket file inside its state dir. Answers with the end as the
// config holds it, or with what is wrong in a few words — the server refuses the same.
function forward_here_parse(text)
{
    const said = text.trim();
    if (/^\d+$/.test(said)) {
        return {here: true, port: Number(said)};
    }
    if (/^[A-Za-z0-9._-]+:\d+$/.test(said)) {
        return 'Loopback only';
    }
    if (said.startsWith('/') || said.startsWith('~')) {
        return 'Relative path: sockets/loki.sock';
    }
    if (said.length > 100) {
        return 'Max 100 characters';
    }
    if (said.split('/').every(v => (v !== '') && (v !== '.') && (v !== '..')) === false) {
        return 'Relative path, no ..';
    }
    return {here: true, socket: said};
}

export default forward_here_parse;
