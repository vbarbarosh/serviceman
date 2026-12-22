// One end of a forward as it is written: a socket's path, an address, or a port alone. folder is
// serviceman's own state dir, where a socket of its own lands; without it such a socket is said
// as it is typed, from that folder.
function forward_end_text(forward_end, folder)
{
    if (typeof forward_end.socket === 'string') {
        return (forward_end.here && (folder !== undefined)) ? `${folder}/${forward_end.socket}` : forward_end.socket;
    }
    return (typeof forward_end.host === 'string') ? `${forward_end.host}:${forward_end.port}` : String(forward_end.port);
}

export default forward_end_text;
