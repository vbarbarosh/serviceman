// The mutable half of a remote: the link its agent dials in on, and what it says about itself
//
//     stood    how its link stood last, as it is kept (remote_linked_known)
function remote_state(stood)
{
    return {
        socket: null,
        phase: 'offline',
        address: null,
        agent_version: null,
        agent_built: null,
        // When it was last asked to fetch a newer agent, so it is not asked on every tick —
        // and what it answered when it would not, so the page can say why it stays old
        update_asked_at: null,
        update_refused: null,
        // The build it ran when last asked, and how many asks in a row it answered and did not
        // take: an agent that says it started and comes back as itself is stuck, whatever it says
        update_asked_build: null,
        update_not_taken: 0,
        // The groups this machine has already told us about, so each one is announced once
        groups: new Set(),
        // Why a line it sent, its hello or its stats could not be kept as they came, each
        // reason said once a link (remote_attach): {reason: true}
        lines_refused: {},
        connected_at: null,
        left_at: (typeof stood === 'number') ? stood : null,
        // Whether its agent ever dialled in: a machine only named so far is not one that went
        linked_once: (stood !== 'never'),
        // The last time anything at all came in on this link — a beat, an answer, a line of
        // output. A machine that is talking is a machine nobody has to ask about.
        heard_at: null,
        // What the machine said it was doing when it went, when it said anything — and what
        // this end concluded when it said nothing
        leaving: null,
        gone_reason: null,
        // Whether this end has already said the machine went quiet, so it says it once
        quiet_said: false,
        // Since when a call it was sent has gone unanswered past its wait, while its link stays
        // up; null while it answers (remote_call)
        unanswered_since: null,
        unanswered_method: null,
        // The tags the machine says of itself, for as long as it is connected
        declared: [],
        // What it says it is (its hello) and what moves on it (its stats): its own word, kept
        // only when of the shape its readers take it to be (remote_said_refusal), null
        // otherwise. Both stay when its link goes: a machine away is shown with what it last
        // said.
        resources: null,
        stats: null,
        // Whether serviceman's own container runs there, once the machine said so (serviceman_here)
        serviceman_here: false,
        // The upgrade running on that machine, if one is: its lines as they arrive, and how it
        // ended. Asked for by hand, cancelled by hand, kept until the next one is asked for.
        apt: {phase: 'idle', lines: [], started_at: null, ended_at: null, error: null, containers: null},
        // A restart asked from the page, followed until the machine is back (machine_restart)
        restart: null,
        restart_timer: null,
        // What it was last told about Logline on this link, the moment its collection began
        // there, and why the last telling failed. A telling in flight is here too, so two never
        // overlap.
        logline_told: null,
        logline_floor: null,
        // The door table it said it serves, where its peers reach it, and why the last telling
        // failed. The peer stays when the link goes: a machine away is still somebody's peer.
        doors_told: null,
        doors_wanted: null,
        doors_sending: null,
        doors_peer: null,
        doors_error: null,
        // The forwards it was told to listen for on this link, a telling in flight, what it
        // answered for each ({name: {at, error}}), and why the last telling failed. What it
        // answered stays while it is away: an agent keeps its forwards listening between links.
        forwards_told: null,
        forwards_sending: null,
        forwards_said: null,
        forwards_error: null,
        // The mounts it was told to make, a telling in flight, what it answered
        // ({root, items: [{label, path, mode, state, error}], leaving}), when, and why the last
        // telling failed. What it answered stays while it is away, as it was then.
        mounts_sending: null,
        mounts_said: null,
        mounts_said_at: null,
        mounts_error: null,
        logline_error: null,
        logline_busy: null,
        // The addresses its token was issued for, and when
        logline_ips: null,
        logline_issued_at: null,
        latency_ms: null,
        throughput_bps: null,
        measured_at: null,
        // Its charts as last read, by range: shown while it is away, and kept across links
        metrics: {},
        // Its uptime by day as last read, shown while it is away the same way
        uptime: null,
        // Its hardware as last read, and when: shown while it is away the same way
        hardware: null,
        // Both read every half minute by serviceman itself: true while that read is on its way
        metrics_keeping: false,
        calls: {},
        next_call_id: 0,
        streams: {},
        // How many of them the machine opened: no more than tunnel_inbound takes at once
        streams_in: 0,
        next_stream_id: 0,
        // The files its containers mount that its agent may not open, asked once a link
        // (problems_of_remote): {path: true}
        stat_refused: {},
        last_error: null,
    };
}

module.exports = remote_state;
