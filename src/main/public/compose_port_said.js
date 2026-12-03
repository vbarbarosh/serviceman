// The port inside that a docker service's compose file publishes first, read from its lines as
// a person reads them: under `ports:`, the last number of "127.0.0.1:18080:80", "8080:80",
// "127.0.0.1::80" or "80", written a line each or in brackets, or `target: 80` in the long
// form. null when it publishes none.
//
//     text  the compose file as it is
function compose_port_said(text)
{
    let indent = null;
    for (const line of String(text).split('\n')) {
        const depth = line.search(/\S/);
        if (depth === -1) {
            continue;
        }
        if ((indent !== null) && (depth <= indent)) {
            indent = null;
        }
        const inline = /^\s*ports:\s*\[\s*["']?(?:[0-9.]*:)?(?:\d*:)?(\d+)/.exec(line);
        if (inline !== null) {
            return Number(inline[1]);
        }
        if (/^\s*ports:\s*$/.test(line)) {
            indent = depth;
            continue;
        }
        if (indent === null) {
            continue;
        }
        const short = /^\s*-\s*["']?(?:[0-9.]*:)?(?:\d*:)?(\d+)(?:\/tcp)?["']?\s*$/.exec(line);
        const target = /^\s*(?:-\s*)?target:\s*(\d+)\s*$/.exec(line);
        const found = (short === null) ? target : short;
        if (found !== null) {
            return Number(found[1]);
        }
    }
    return null;
}

export default compose_port_said;
