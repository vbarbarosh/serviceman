const streams_of = require('./streams_of');

// Whether a machine is at work now, for the ring around its light on Home: a copy of a service
// starting or stopping there, a service on it doing something (a pull), apt installing, a Docker
// long action, a mend from the Security page. One that is away is not.
//
//     services  the services' views (view_from_service)
function remote_is_busy(app, remote, services)
{
    const state = remote.state;
    if (state.phase !== 'online') {
        return false;
    }
    if ((state.apt !== undefined) && (state.apt !== null) && (state.apt.phase === 'running')) {
        return true;
    }
    const docker = `/api/v1/remotes/${encodeURIComponent(remote.name)}/docker`;
    if (Array.from(streams_of(app).values()).some(v => (v.kind === 'lines') && (v.ended_at === null) && (v.base === docker))) {
        return true;
    }
    return app.security.mending.has(remote.name) || services.some(v => service_is_busy_on(v, remote.name));
}

// A service is on the machines its copies run on, or, with none placed yet, on those it may run on
function service_is_busy_on(service, name)
{
    const placed = service.instances.filter(v => (v.remote !== null));
    const here = (placed.length > 0) ? placed.some(v => (v.remote === name)) : (Array.isArray(service.remotes) && service.remotes.includes(name));
    return (here && (service.doing !== null)) || placed.some(v => (v.remote === name) && ((v.phase === 'starting') || (v.phase === 'stopping')));
}

module.exports = remote_is_busy;
