const database_env = require('./database_env');
const database_network = require('./database_network');
const folder_env_inside = require('./folder_env_inside');
const program_devices = require('../../../helpers/program_devices');
const remote_can = require('./remote_can');
const service_with_env_kept = require('./service_with_env_kept');

// A docker service, or a program run in an image, as its container is made: the databases it
// picked in its env, reached by name on their network, and the folders it picked mounted, their
// variables saying where. Its start makes the container of it and labels it with its spec, and
// a container found is kept, adopted or woken by its machine's door only when it is the one this
// same service makes (container_wanted).
// An image with no network of its own is made on the databases'; a program is where its agent
// can make it so, and is joined to it once made where the agent is older. The variables kept for a
// program are with it, apart from its env (service_with_env_kept). Of the devices it is given, the
// video card is the nodes that machine has open, as it said last: one that came or went makes another
// container of it, and where there is none it is the container it would be without.
//
//     {joins, service}  joins: it picked a database
function docker_service_as_made(app, remote, given)
{
    const picked = database_env(app, remote, given, true);
    const folders = folder_env_inside(given);
    const joins = (Object.keys(picked).length > 0);
    const laid = service_with_env_kept(app, remote, given);
    const service = Object.assign({}, laid, {
        env: Object.assign({}, laid.env, folders.env, picked),
        volumes: ((given.volumes === undefined) ? [] : given.volumes).concat(folders.volumes),
        network: network_of(remote, given, joins),
        devices: devices_of(remote, given),
    });
    return {joins, service};
}

function devices_of(remote, given)
{
    const {resources} = remote.state;
    const gpu_nodes = ((resources === undefined) || (resources === null)) ? null : resources.gpu_nodes;
    return program_devices.nodes_of((given.devices === undefined) ? [] : given.devices, gpu_nodes);
}

function network_of(remote, given, joins)
{
    if (given.type === 'shell') {
        return (joins && remote_can(remote, 'program_network')) ? database_network : null;
    }
    return (joins && (given.network === null)) ? database_network : given.network;
}

module.exports = docker_service_as_made;
