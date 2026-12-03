const service_app_folder = require('./service_app_folder');
const service_compose_folder = require('./service_compose_folder');

// The folder a new version of a service goes to, or null for one that takes none: an app
// folder's, run as bin/run, or a docker service's kept as a folder with its compose file. Only
// such a folder says where the app is and what in it is kept: data/.
function service_version_folder(service)
{
    const compose = service_compose_folder(service);
    return (compose === null) ? service_app_folder(service) : compose.replace(/\/+$/, '');
}

module.exports = service_version_folder;
