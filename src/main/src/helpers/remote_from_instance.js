const remote_candidates = require('./remote_candidates');

// The machine an instance was reserved on. Everything after the start asks this, never the
// service's list: the list says where it may run, the instance says where it does.
function remote_from_instance(app, service, instance)
{
    if (instance.remote === null) {
        // Nothing is reserved yet — the first machine it may run on is the one to ask
        const remote = remote_candidates(app, service)[0];
        if (remote === undefined) {
            throw new Error(`${service.name}: no machine for ${service.remotes.join(', ')}`);
        }
        return remote;
    }
    const remote = app.remote_by_name[instance.remote];
    if (remote === undefined) {
        throw new Error(`${service.name}: no machine named ${instance.remote}`);
    }
    return remote;
}

module.exports = remote_from_instance;
