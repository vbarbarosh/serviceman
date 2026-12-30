// What one answer of a service's variables writes: {service, kept}. service is its entry in the
// config as it is to be, null when it stays as it is; kept the variables out of the config,
// {NAME: value} with null for one to take away, or null for none. Throws when the row it is about
// has gone from the entry since it was drawn.
//
//     entry     the service as the config has it now
//     change    {kind, was, …}: kind 'env' with rows [{name, value, secret}], 'database' with
//               pick {server, database, env}, 'folder' with folder {path, env}, 'store' with
//               store {server}, or 'drop'; was is the row it takes the place of
//               (service_variable_rows), null for a new one
function service_variables_change(entry, change)
{
    const {kind, was} = change;
    const env = Object.entries(entry.env || {});
    const databases = (entry.databases || []).slice();
    const folders = (entry.folders || []).slice();
    const kept = {};
    let store = entry.store;

    // The place of what is written: the row's own, taken out for it, or the end of the list
    const lists = {env, database: databases, folder: folders};
    const list = lists[(kind === 'drop') ? was.kind : kind];
    const is_moved = (was !== null) && (lists[was.kind] !== undefined);
    const at = is_moved ? place_of(lists[was.kind], was) : 0;
    if (is_moved) {
        lists[was.kind].splice(at, 1);
    }
    const place = is_moved ? at : ((list === undefined) ? 0 : list.length);

    if (kind === 'env') {
        env.splice(place, 0, ...change.rows.filter(v => (v.secret === false)).map(v => [v.name, v.value]));
        for (const row of change.rows.filter(v => v.secret)) {
            kept[row.name] = row.value;
        }
    }
    else if (kind === 'database') {
        databases.splice(place, 0, change.pick);
    }
    else if (kind === 'folder') {
        folders.splice(place, 0, change.folder);
    }
    else if (kind === 'store') {
        store = change.store;
    }
    else if (was.kind === 'kept') {
        kept[was.name] = null;
    }
    else if (was.kind === 'store') {
        store = undefined;
    }

    const service = Object.assign({}, entry, {env: Object.fromEntries(env), databases, folders, store});
    for (const key of ['env', 'databases', 'folders', 'store']) {
        if ((service[key] === undefined) || (service[key] === null) || (Object.keys(service[key]).length === 0)) {
            delete service[key];
        }
    }
    return {service: (JSON.stringify(service) === JSON.stringify(entry)) ? null : service, kept: (Object.keys(kept).length === 0) ? null : kept};
}

// Where the row stands in the entry now, by what it is: the config may have changed since
function place_of(list, was)
{
    const is_same = {
        env: v => (v[0] === was.name),
        database: v => (v.server === was.server) && (v.database === was.database) && ((v.env || 'DATABASE_URL') === was.name),
        folder: v => ((v.path || null) === was.path) && ((v.env || 'FILES_DIR') === was.name),
    }[was.kind];
    const out = list.findIndex(is_same);
    if (out === -1) {
        throw new Error(`${was.name} is not there any more: it was changed elsewhere meanwhile`);
    }
    return out;
}

export default service_variables_change;
