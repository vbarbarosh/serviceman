const door_peer_known = require('./door_peer_known');
const remote_can = require('./remote_can');

// How the bytes of a copy between two machines go straight, from one's agent to the other's:
// {peer, why}. `peer` is where the agent of the machine copied from listens, {addresses, port},
// for the one copied to to dial; null for a copy within one machine, whose agent reads its own
// disk. When they cannot, `why` says it, for the person looking at the copy.
//
//     from, to    the machines' names
function copy_straight_of(app, from, to)
{
    for (const name of [from, to]) {
        if (remote_can(app.remote_by_name[name], 'copy_straight') === false) {
            return {peer: null, why: `${name}'s agent is older than straight copies: update it`};
        }
    }
    if (from === to) {
        return {peer: null, why: ''};
    }

    // What it said at its hello, or what it said before serviceman started
    const peer = app.remote_by_name[from].state.doors_peer || door_peer_known(app, from);
    if ((peer === null) || (Array.isArray(peer.addresses) === false) || (peer.addresses.length === 0)) {
        return {peer: null, why: `${from}'s agent listens for no other machine: its peer port is off, or it is not on the tailnet`};
    }
    return {peer: {addresses: peer.addresses, port: peer.port}, why: ''};
}

module.exports = copy_straight_of;
