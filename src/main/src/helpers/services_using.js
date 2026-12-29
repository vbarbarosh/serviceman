const path = require('path');
const remote_candidates = require('./remote_candidates');
const service_move_things = require('./service_move_things');

// The other services that may run on a machine and need some of these paths or docker volumes of
// it: one that runs in such a folder, or was given something in it. Read from the config, so one
// that sleeps counts as one that runs.
//
//     service   the one whose they are, left out
//
//     [{name, at}]    at, the path or the volume it needs, the first of them
function services_using(app, service, remote, {paths, volumes})
{
    const services_dir = service_move_things.services_dir_of(remote);
    const out = [];
    for (const other of app.services.filter(v => (v !== service) && (v.type !== 'files') && remote_candidates(app, v).includes(remote))) {
        const cwd = (typeof other.cwd === 'string') ? [path.posix.resolve(services_dir, other.cwd)] : [];
        const given = (other.volumes || []).concat((other.folders || []).map(v => ({kind: 'path', source: v.path})));
        const needs = cwd.concat(given.filter(v => (v.kind === 'path') && (v.source !== null)).map(v => v.source));
        const at = needs.find(v => paths.some(vv => (v === vv) || v.startsWith(`${vv}/`))) || given.filter(v => v.kind === 'volume').map(v => v.source).find(v => volumes.includes(v));
        if (at !== undefined) {
            out.push({name: other.name, at});
        }
    }
    return out;
}

module.exports = services_using;
