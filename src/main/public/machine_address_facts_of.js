// Where a machine is reached, a fact a line for the Machine card's Addresses: its tailnet name, then each
// address under the network it is on, the tailnet's first and the internet's last
//
//     machine    what its agent says of it: {tailnet: {name, ip} | null, addresses: ['192.0.2.10']}
//     ->         [{label: 'Public', value: '192.0.2.10', more: [], is_code: true}]
function machine_address_facts_of(machine)
{
    const tailnet = machine.tailnet || {name: null, ip: null};
    const said = Array.isArray(machine.addresses) ? machine.addresses : [];
    const addresses = Array.from(new Set((tailnet.ip ? [tailnet.ip] : []).concat(said)));
    const named = tailnet.name ? [{label: 'Tailnet name', value: tailnet.name}] : [];
    const known = NETWORKS.flatMap(v => addresses.filter(vv => (network_of(vv) === v)).map(vv => ({label: v, value: vv})));
    return named.concat(known).map(v => Object.assign(v, {more: [], is_code: true}));
}

// In the order they are listed
const NETWORKS = ['Tailnet', 'LAN', 'Link-local', 'Public'];

function network_of(address)
{
    const text = address.toLowerCase();
    if (/^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./.test(text) || text.startsWith('fd7a:115c:a1e0:')) {
        return 'Tailnet';
    }
    if (/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(text) || /^f[cd][0-9a-f]{2}:/.test(text)) {
        return 'LAN';
    }
    return (text.startsWith('169.254.') || /^fe[89ab][0-9a-f]:/.test(text)) ? 'Link-local' : 'Public';
}

export default machine_address_facts_of;
