// Where a folder an app picked is, in a container: /data/files, then /data/files-2 for a second
const INSIDE = '/data/files';

// The folders an app picked in its Data tab, as its container is made with them: {env, volumes}. Each is
// mounted, /data/files the first, and its variable names where; the folder kept for it is the agent's
// data/<app>/files, made with the container's other kept folders. A folder of the machine that is not there
// is made, by the agent, as its own user.
function folder_env_inside(service)
{
    const out = {env: {}, volumes: []};
    const rows = (service.folders === undefined) ? [] : service.folders;
    for (let i = 0; i < rows.length; i++) {
        const row = rows[i];
        const suffix = (i === 0) ? '' : `-${i + 1}`;
        const target = `${INSIDE}${suffix}`;
        out.volumes.push((row.path === null) ? {kind: 'kept', source: '', keep: `${service.name}/files${suffix}`, target, readonly: false, create: true} : {kind: 'path', source: row.path, target, readonly: false, create: true});
        out.env[row.env] = target;
    }
    return out;
}

module.exports = folder_env_inside;
