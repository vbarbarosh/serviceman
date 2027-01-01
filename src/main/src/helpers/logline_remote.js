// The machine Logline runs on: the one the service named logline is on, connected. Nothing to
// write in the config: the service already names it. What keeps it from being reached is
// said, in words the page shows.
function logline_remote(app)
{
    const service = app.service_by_name.logline;
    if (service === undefined) {
        throw new Error('No service named logline');
    }
    const name = (Array.isArray(service.remotes) && (service.remotes.length > 0)) ? service.remotes[0] : null;
    if (name === null) {
        throw new Error('Service logline has no machine');
    }
    if (name.startsWith('#')) {
        throw new Error(`Service logline runs on a tag: ${name}`);
    }
    const remote = app.remote_by_name[name];
    if ((remote === undefined) || (remote.state.phase !== 'online')) {
        throw new Error(`${name} is offline`);
    }
    return remote;
}

module.exports = logline_remote;
