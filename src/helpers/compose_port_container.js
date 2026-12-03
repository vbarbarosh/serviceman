// Of the containers `docker compose ps --format json` lists in a folder, the one that publishes
// `port`, the port inside, and where that port landed on the machine: a fixed one written in
// compose.yaml (127.0.0.1:18080:80) or one docker picked (127.0.0.1::80). Compose 2.21 and newer
// print one JSON object a line; older ones print them all as one array.
//
//     text  what `docker compose ps --format json` printed
//     port  the port inside, a number
//
//     {container, upstream, ports}
//     container  its name, null when no container there publishes the port
//     upstream   {host, port}; 127.0.0.1 for a port published on every address; null with it
//     ports      what the folder publishes, for a refusal: ['web 80 at 127.0.0.1:18080']
function compose_port_container(text, port)
{
    const out = {container: null, upstream: null, ports: []};
    for (const item of items_read(text)) {
        for (const publisher of (Array.isArray(item.Publishers) ? item.Publishers : [])) {
            if (publisher.PublishedPort > 0) {
                out.ports.push(`${item.Service} ${publisher.TargetPort} at ${publisher.URL || '0.0.0.0'}:${publisher.PublishedPort}`);
            }
            if ((out.container === null) && (publisher.TargetPort === port) && (publisher.PublishedPort > 0)) {
                const host = String(publisher.URL || '');
                out.container = item.Name;
                out.upstream = {host: ['', '0.0.0.0', '::'].includes(host) ? '127.0.0.1' : host, port: publisher.PublishedPort};
            }
        }
    }
    return out;
}

function items_read(text)
{
    const trimmed = String(text).trim();
    if (trimmed.startsWith('[')) {
        return JSON.parse(trimmed);
    }
    return trimmed.split('\n').filter(v => v.trim() !== '').map(v => JSON.parse(v));
}

module.exports = compose_port_container;
