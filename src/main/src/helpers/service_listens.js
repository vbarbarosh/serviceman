const docker_container_name = require('./docker_container_name');
const remote_call = require('./remote_call');
const remote_can = require('./remote_can');
const remote_from_instance = require('./remote_from_instance');

// A machine or a docker that does not answer holds no failed start for longer
const READ_TIMEOUT_MS = 15000;
// A line of /proc/net/tcp: its number, the address it is bound to, its peer's, its state; 0A is
// one that listens
const RE_SOCKET = /^\s*\d+: ([0-9A-F]+):([0-9A-F]{4}) [0-9A-F]+:[0-9A-F]{4} 0A /;
// Docker's own name server, in every container on a network somebody made
const DOCKER_DNS = '127.0.0.11';
// Every address of the machine or the container, as ss writes it and as /proc has it
const EVERY = ['*', '0.0.0.0', '::'];

// What a service on its way up does listen on, for a start that nothing answers: the port it was
// given stands in one place, the one it took in another, and only its sockets say which. A
// program's are those of its process and of the ones it started, as the machine lists them; a
// container's are read in it, or, with nothing in it to read them with, its image says which
// ports it opens.
//
//     {ports, apart, from}
//     ports   those that would answer, were one of them its publish.port, the lowest first
//     apart   {address, port}: it listens there for itself alone, where nothing reaches it
//     from    sockets, or image when only its image could say
async function service_listens(app, service, instance)
{
    const remote = remote_from_instance(app, service, instance);
    if ((service.type === 'docker') || (service.image !== null)) {
        return await container_listens(app, remote, service, docker_container_name(service, instance.slot));
    }
    if ((instance.pid === null) || (remote_can(remote, 'port_list') === false) || (remote_can(remote, 'proc_list') === false)) {
        return listens_of([], () => false);
    }
    const [sockets, processes] = await Promise.all([
        remote_call(app, remote, 'port_list', {}, READ_TIMEOUT_MS),
        remote_call(app, remote, 'proc_list', {}, READ_TIMEOUT_MS),
    ]);
    const own = pids_under(processes.items, instance.pid);
    const bound = sockets.items.filter(v => (v.proto === 'tcp') && v.users.some(vv => own.has(vv.pid))).map(v => ({address: v4_plain(v.address), port: v.port}));

    // serviceman reaches a program at its machine's 127.0.0.1
    return listens_of(bound, v => EVERY.includes(v) || (v === '127.0.0.1'));
}

async function container_listens(app, remote, service, container)
{
    if (container === null) {
        return listens_of([], () => false);
    }
    const inside = await docker_read(app, remote, ['exec', container, 'cat', '/proc/net/tcp', '/proc/net/tcp6']);

    // Without IPv6 the second file is not there: cat fails, and the first is still read
    if (inside.stdout.includes('local_address')) {
        // Its published port leads to its address on docker's network, never to its loopback
        return listens_of(sockets_from_proc(inside.stdout), v => (v.startsWith('127.') === false) && (v !== '::1'));
    }
    const answer = await docker_read(app, remote, ['inspect', '--format', '{{json .Config.ExposedPorts}}', container]);
    const exposed = answer.ok ? Object.keys(JSON.parse(answer.stdout) || {}) : [];

    // docker counts the port it publishes among the image's own
    const ports = exposed.filter(v => v.endsWith('/tcp')).map(v => parseInt(v, 10)).filter(v => v !== service.port);
    return Object.assign(listens_of(ports.map(v => ({address: '0.0.0.0', port: v})), () => true), {from: 'image'});
}

function docker_read(app, remote, argv)
{
    return remote_call(app, remote, 'docker', {argv}, READ_TIMEOUT_MS);
}

function listens_of(bound, is_reached)
{
    const ports = new Set(bound.filter(v => is_reached(v.address)).map(v => v.port));
    return {
        ports: Array.from(ports).sort((a, b) => a - b),
        apart: bound.filter(v => (ports.has(v.port) === false)),
        from: 'sockets',
    };
}

// A program's process and every one under it: bin/run starts a shell, and the shell the program
function pids_under(processes, pid)
{
    const out = new Set([pid]);
    let before = 0;
    while (out.size > before) {
        before = out.size;
        for (const {pid: child, ppid} of processes) {
            if (out.has(ppid)) {
                out.add(child);
            }
        }
    }
    return out;
}

function sockets_from_proc(text)
{
    const out = [];
    for (const line of text.split('\n')) {
        const found = RE_SOCKET.exec(line);
        if (found === null) {
            continue;
        }
        const address = address_from_hex(found[1]);
        if (address !== DOCKER_DNS) {
            out.push({address, port: parseInt(found[2], 16)});
        }
    }
    return out;
}

// 0100007F is 127.0.0.1: the kernel prints an address as the numbers it keeps, a v6 one as four
function address_from_hex(hex)
{
    const words = hex.match(/.{8}/g);
    if ((words.length === 1) || (hex.startsWith('0000000000000000FFFF0000'))) {
        return words.at(-1).match(/../g).reverse().map(v => parseInt(v, 16)).join('.');
    }
    if (/^0+$/.test(hex)) {
        return '::';
    }
    return (hex === '00000000000000000000000001000000') ? '::1' : 'its own address';
}

// ::ffff:127.0.0.1 is 127.0.0.1, as a program that speaks both writes it
function v4_plain(address)
{
    return address.replace(/^::ffff:(?=\d+\.)/, '');
}

module.exports = service_listens;
