const service_env_kept = require('./service_env_kept');

// The names of the variables a program has, in order, and never a value: those of its config, those
// kept for it, and those the databases and folders it picked fill
function service_env_names(app, service)
{
    const kept = service_env_kept(app, service.name) || {};
    const names = Object.keys(service.env).concat(Object.keys(kept)).filter(v => (kept[v] !== null));
    return Array.from(new Set(names.concat(service_env_names.picked(service)))).sort();
}

// Those the databases and folders it picked fill, whatever else it is given under their names
service_env_names.picked = function (service) {
    return service.databases.concat(service.folders).map(v => v.env);
};

module.exports = service_env_names;
