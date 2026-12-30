// What a database's URL shows of its password: the page never has it
const DOTS = '•'.repeat(8);

// Each engine as its URL says it and its servers are named: its scheme and its port inside
const ENGINES = {
    mysql: {label: 'MySQL', scheme: 'mysql', port: 3306},
    postgresql: {label: 'PostgreSQL', scheme: 'postgresql', port: 5432},
    couchdb: {label: 'CouchDB', scheme: 'http', port: 5984},
    mongodb: {label: 'MongoDB', scheme: 'mongodb', port: 27017},
};

// The databases of the Databases page as an app may be given them, by server: those with a user
// serviceman made, on its own machine, or on another whose port is brought to its machine, for a
// program there (a container has a 127.0.0.1 of its own, which the forward does not listen on);
// the others are there too, and say why they cannot be picked.
//
//     servers    the servers of GET /api/v1/databases
//     app        a service of the status
//     ->         [{server, label, options: [{key: 'pg-1/shop', label, disabled, server, database,
//                why: it cannot be picked, 'not brought here', or '',
//                forward: the one it is reached through, null on its own machine,
//                reach: brought there, out of a container's reach,
//                url: as the app finds it, its password dots}]}]
function app_databases(servers, app)
{
    const machine = ((app.remotes === undefined) || (app.remotes.length === 0)) ? null : app.remotes[0];
    const out = [];
    for (const server of servers) {
        const forward = (server.remote === machine) ? null : forward_at(server, machine);
        const reach = (forward !== null) && (app.runs_in !== 'machine');
        let away = '';
        if ((server.remote !== machine) && (forward === null)) {
            away = 'not brought here';
        }
        else if (reach) {
            away = 'out of a container\'s reach';
        }
        else if ((forward !== null) && forward.off) {
            away = 'its forward set aside';
        }
        const options = server.databases.map(function (database) {
            const why = away || ((database.user === null) ? 'made outside serviceman' : '');
            const place = (server.remote === machine) ? '' : `, ${(why === '') ? 'from' : 'on'} ${server.title}`;
            return {
                key: `${server.name}/${database.name}`,
                label: `${database.name} · ${server.name}${place}${(why === '') ? '' : `, ${why}`}`,
                disabled: (why !== '') || (server.phase !== 'up'),
                why,
                server,
                database,
                forward,
                reach,
                url: url_of(server, database, forward, app),
            };
        });
        if (options.length > 0) {
            out.push({server: server.name, label: `${server.name} · ${engine_of(server).label} ${server.version} on ${server.title}`, options});
        }
    }
    return out;
}

// As the app finds it: by the server's name on the databases' network for an app in a container,
// on 127.0.0.1 at its port for a program on the machine, and at its forward's port for a program
// on another
function url_of(server, database, forward, app)
{
    const engine = engine_of(server);
    const user = (database.user === null) ? '…' : database.user;
    const port = (forward === null) ? server.port : forward.to.port;
    const host = (app.runs_in === 'machine') ? `127.0.0.1:${port}` : `serviceman-db-${server.name}:${engine.port}`;
    const tail = (server.engine === 'couchdb') ? '' : `/${database.name}`;
    return `${engine.scheme}://${user}:${DOTS}@${host}${tail}`;
}

// A server's engine as its URL says it; one the page does not know is said by its own name
function engine_of(server)
{
    return ENGINES[server.engine] || {label: server.engine, scheme: server.engine, port: ''};
}

// The first of a server's forwards that listens on a port at a machine, one set aside only when
// no other does, or null; as database_url.js picks it
function forward_at(server, machine)
{
    const there = (server.forwards || []).filter(v => (v.to.here === false) && (v.to.remote === machine) && (v.to.port !== null));
    return there.find(v => v.off === false) || there[0] || null;
}

export default app_databases;
