const path = require('path');
const remote_call = require('./remote_call');
const volume_keep_root = require('./volume_keep_root');

// The folders an app picked in its Data tab, at the start of a program on the machine itself: {<env>:
// <path>}, each folder's own path there, the one kept for it, the agent's data/<app>/files, made now. A
// folder of the machine that is not there is made, by the agent, as its own user. In a container each is
// mounted (folder_env_inside).
async function folder_env(app, remote, service)
{
    const out = {};
    const rows = (service.folders === undefined) ? [] : service.folders;
    for (let i = 0; i < rows.length; i++) {
        const row = rows[i];
        const suffix = (i === 0) ? '' : `-${i + 1}`;
        let where = row.path;
        if (where === null) {
            const root = volume_keep_root(app, remote);
            if (root === null) {
                throw new Error(`the agent on ${remote.name} does not say where it keeps things, so ${service.name} has no folder kept for it: run bin/update on that machine`);
            }
            where = path.posix.join(root, 'data', service.name, `files${suffix}`);
        }
        await remote_call(app, remote, 'dir_create', {path: where});
        out[row.env] = where;
    }
    return out;
}

module.exports = folder_env;
