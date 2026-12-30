const agent_dir = require('./agent_dir');
const agent_doors_state = require('./agent_doors_state');
const agent_say = require('./agent_say');
const agent_tunnel = require('./agent_tunnel');
const fs = require('fs');
const net = require('net');
const path = require('path');

// Beside the door, for this agent alone: what it hands to serviceman goes in here and comes out
// over the link, byte for byte, exactly as the door carried everything before it routed
const RELAY_NAME = 'relay.sock';
// The same for what another machine's door asked of this one: serviceman is told so with the stream, which
// no visitor can say, and holds it to that door's rules (tunnel_inbound)
const PEERS_NAME = 'peers.sock';

const opened = {};

// The relay's file, opened the first time a door asks for it — the machine's own door
// (agent_http_serve) or a board's on its loopback (agent_local_serve) — and kept for the life of
// the agent. Only the agent's user may open it.
function agent_relay(group)
{
    return file_opened(group, RELAY_NAME, {});
}

// The file for a peer's requests (agent_peer_serve)
agent_relay.peers = function (group) {
    return file_opened(group, PEERS_NAME, {peer: true});
};

function file_opened(group, name, http)
{
    if (opened[name] !== undefined) {
        return opened[name];
    }
    const file = path.join(agent_dir(), name);
    const relaying = net.createServer(function (socket) {
        socket.on('error', function () {
            socket.destroy();
        });
        if (agent_doors_state.link === null) {
            socket.destroy();
            return;
        }
        agent_tunnel.open(agent_doors_state.link, socket, {http});
    });
    relaying.on('error', function (error) {
        agent_say(group, 'http_socket_error', {socket: file, reason: error.message});
    });
    try {
        fs.unlinkSync(file);
    }
    catch {
        // It was not there, which is the usual case
    }
    relaying.listen(file, function () {
        fs.chmodSync(file, 0o600);
    });
    opened[name] = file;
    return file;
}

module.exports = agent_relay;
