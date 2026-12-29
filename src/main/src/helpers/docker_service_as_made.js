const database_env = require('./database_env');
const database_up = require('./database_up');
const folder_env = require('./folder_env');
const remote_can = require('./remote_can');
const service_with_env_kept = require('./service_with_env_kept');

// A docker service, or a program run in an image, as its container is made: the databases it
// picked in its env, reached by name on their network, and the folders it picked mounted, their
// variables saying where. Its start makes the container of it and labels it with its spec, and
// a container found running is adopted only when its label is the spec of this same service.
// An image with no network of its own is made on the databases'; a program is where its agent
// can make it so, and is joined to it once made where the agent is older. The variables kept for a
// program are with it, apart from its env (service_with_env_kept).
//
//     {joins, service}  joins: it picked a database
async function docker_service_as_made(app, remote, given)
{
    const picked = database_env(app, remote, given, true);
    const folders = await folder_env(app, remote, given, true);
    const joins = (Object.keys(picked).length > 0);
    const laid = service_with_env_kept(app, remote, given);
    const service = Object.assign({}, laid, {
        env: Object.assign({}, laid.env, folders.env, picked),
        volumes: ((given.volumes === undefined) ? [] : given.volumes).concat(folders.volumes),
        network: network_of(remote, given, joins),
    });
    return {joins, service};
}

function network_of(remote, given, joins)
{
    if (given.type === 'shell') {
        return (joins && remote_can(remote, 'program_network')) ? database_up.NETWORK : null;
    }
    return (joins && (given.network === null)) ? database_up.NETWORK : given.network;
}

module.exports = docker_service_as_made;
