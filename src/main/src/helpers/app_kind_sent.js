const service_version_folder = require('./service_version_folder');

// The kind of app a PUT under /api/v1/apps sends a service as: files, socket, folder for an app
// folder run in an image on a remote, or null for none
function app_kind_sent(service)
{
    if (service.type === 'files') {
        return 'files';
    }
    if ((service.type === 'shell') && (service.image !== null) && (service_version_folder(service) !== null)) {
        return 'folder';
    }
    if ((service.type === 'external') && (service.upstream !== undefined) && (service.upstream !== null) && (service.upstream.socket !== undefined)) {
        return 'socket';
    }
    return null;
}

module.exports = app_kind_sent;
