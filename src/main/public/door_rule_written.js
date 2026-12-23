// The rule of a door that answers a name, as it is written there: the name's own, or else the
// first pattern it is under, as the door itself picks it (inbound_rule); null for none.
//
//     inbound    the machine's rules, by the name or the pattern each is written for
//     host       a whole name: shop.example.com
function door_rule_written(inbound, host)
{
    if (inbound[host] !== undefined) {
        return host;
    }
    return Object.keys(inbound).find(v => v.startsWith('*.') && host.endsWith(v.slice(1)) && (host.length > v.length - 1)) || null;
}

export default door_rule_written;
