const log_event = require('./log_event');
const remote_containers_running = require('./remote_containers_running');

// Whether serviceman itself runs on this machine: its own container is among the ones running
// there, as the machine said when it connected (serviceman_here.ask) or at its last Security look.
// What serviceman keeps itself is on that machine, and the pages say so by its name. The Updates
// page says so before Install is pressed, since that machine goes last, alone; Install itself asks
// the machines again (own_remote). False before either, and where serviceman runs outside docker.
//
//     app       {own_container, security: {seen}}
//     remote    {name, state: {serviceman_here}}
//     ->        true or false
function serviceman_here(app, remote)
{
    if (remote.state.serviceman_here) {
        return true;
    }
    if ((app.own_container === null) || (app.own_container === undefined) || (app.security === undefined)) {
        return false;
    }
    const seen = app.security.seen.get(remote.name);
    const docker = ((seen === undefined) || (seen.facts === null) || (seen.facts === undefined)) ? null : seen.facts.docker;
    return (docker !== null) && (docker !== undefined) && Array.isArray(docker.ids) && docker.ids.includes(app.own_container);
}

// A machine that connects is asked at once: after a start of serviceman the first Security look at
// it takes a minute or more. A yes holds for as long as serviceman runs, so no other is asked then.
serviceman_here.ask = async function (app, remote) {
    if ((app.own_container === null) || (remote.state.resources.docker === null) || app.remotes.some(v => v.state.serviceman_here)) {
        return;
    }
    try {
        const list = await remote_containers_running(app, remote);
        remote.state.serviceman_here = (list !== null) && list.some(v => (v.id === app.own_container));
    }
    catch (error) {
        log_event(app, 'serviceman_here_error', {remote: remote.name, reason: error.message});
    }
};

module.exports = serviceman_here;
