// What a service is given, a row each, in the order its card shows them: its variables, those of
// its entry in the config and those kept out of it, the databases and the folders that fill one,
// its store for each user, and the secrets its program reads by name.
//
//     entry      the service as the config has it
//     env        the variables kept for it, [{name, length}]
//     secrets    its secrets, [{name, length}]
//     ->         [{key: 'env:MODE', kind: 'env', name: 'MODE', value: 'production'},
//                {key: 'kept:APP_TOKEN', kind: 'kept', name: 'APP_TOKEN', length: 40},
//                {key: 'database:0', kind: 'database', name: 'DATABASE_URL', server, database},
//                {key: 'folder:0', kind: 'folder', name: 'FILES_DIR', path, index: 0},
//                {key: 'store', kind: 'store', name: '/_couch', server}, …]
function service_variable_rows(entry, env, secrets)
{
    // The one kept for it wins over the config's
    const plain = Object.entries(entry.env || {}).filter(v => env.every(vv => (vv.name !== v[0])));
    const store = ((entry.store === undefined) || (entry.store === null)) ? [] : [{key: 'store', kind: 'store', name: '/_couch', server: entry.store.server}];
    return [
        ...plain.map(v => ({key: `env:${v[0]}`, kind: 'env', name: v[0], value: String(v[1])})),
        ...env.map(v => ({key: `kept:${v.name}`, kind: 'kept', name: v.name, length: v.length})),
        ...(entry.databases || []).map((v, i) => ({key: `database:${i}`, kind: 'database', name: v.env || 'DATABASE_URL', server: v.server, database: v.database})),
        ...(entry.folders || []).map((v, i) => ({key: `folder:${i}`, kind: 'folder', name: v.env || 'FILES_DIR', path: v.path || null, index: i})),
        ...store,
        ...secrets.map(v => ({key: `secret:${v.name}`, kind: 'secret', name: v.name, length: v.length})),
    ];
}

export default service_variable_rows;
