// What a start that nothing answers says of the port: where the service does listen, beside the
// port it was given.
//
//     {text: 'listening on 8099, not on 8082', ports: [8099]}
//     ports   those that would answer in its place, for the page to offer
//
// null when there is nothing to say: nothing is known yet, or it listens where it was told to
function listens_said(service, listens)
{
    if ((listens === null) || listens.ports.includes(service.port)) {
        return null;
    }
    const in_container = (service.type === 'docker') || (service.image !== null);
    const inside = in_container ? ' inside' : '';
    if (listens.ports.length > 0) {
        const list = listens.ports.join(', ').replace(/, (\d+)$/, ' and $1');
        const text = (listens.from === 'image') ? `image exposes ${list}, not ${service.port}` : `listening on ${list}${inside}, not on ${service.port}`;
        return {text, ports: listens.ports};
    }

    // The port it was told is the one to speak of, when it is among them
    const apart = listens.apart.find(v => v.port === service.port) || listens.apart[0];
    if (apart === undefined) {
        return null;
    }
    const address = apart.address.includes(':') ? `[${apart.address}]` : apart.address;
    return {text: `listening on ${address}:${apart.port}${inside}, not on ${in_container ? '0.0.0.0' : '127.0.0.1'}`, ports: []};
}

module.exports = listens_said;
