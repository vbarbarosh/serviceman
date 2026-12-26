import machine_is_new from './machine_is_new.js';

// A machine's state as the colour of its dot and its pill: running while it answers, starting
// while what it was asked has waited past a few seconds for an answer (its link up all the
// same), failed while it is away, stopped for one only named so far
function remote_dot(remote)
{
    if (remote.phase !== 'online') {
        return machine_is_new(remote) ? 'stopped' : 'failed';
    }
    return ((remote.unanswered === null) || (remote.unanswered === undefined)) ? 'running' : 'starting';
}

export default remote_dot;
