const assert_service_valid = require('./assert_service_valid');
const boards_from_json = require('./boards_from_json');
const duration_ms_from_text = require('./duration_ms_from_text');
const forwards_from_json = require('./forwards_from_json');
const github_address_parse = require('./github_address_parse');
const join_from_json = require('./join_from_json');
const lifecycle_from_json = require('./lifecycle_from_json');
const load_tests_from_json = require('./load_tests_from_json');
const logline_from_json = require('./logline_from_json');
const mounts_from_json = require('./mounts_from_json');
const path = require('path');
const program_devices = require('../../../helpers/program_devices');
const program_mark = require('./program_mark');
const remotes_from_json = require('./remotes_from_json');
const service_is_app = require('./service_is_app');
const service_version_folder = require('./service_version_folder');
const upstream_from_text = require('./upstream_from_text');
const volumes_from_json = require('./volumes_from_json');

const DEFAULT_LISTEN_HOST = '127.0.0.1';
const DEFAULT_LISTEN_PORT = 8080;
const DEFAULT_CONTROL_HOST = 'serviceman.localhost';
const DEFAULT_CONTROL_PORT = 8081;
const DEFAULT_CONTROL_BIND = '127.0.0.1';
const DEFAULT_APP_PORTS = 3400;
const DEFAULT_SOCKET_MODE = 0o600;
const DEFAULT_START_TIMEOUT = '120s';
const DEFAULT_START_TRIES = 2;
const DEFAULT_STOP_AFTER_IDLE = '10m';
const DEFAULT_REQUEST_TIMEOUT = '60s';

const DEFAULT_BUSY_UP = 0.7;
const DEFAULT_BUSY_DOWN = 0.2;
const DEFAULT_UP_FOR = '10s';
const DEFAULT_DOWN_FOR = '2m';
const DEFAULT_COOL_DOWN = '1m';
const DEFAULT_SCALE_DOWN_AFTER = '2m';
const DEFAULT_WARMUP_WAIT = '2s';
const DEFAULT_RESTART = 'on_failure';

// The kinds of service an agent starts on its machine; the one other kind already runs
// somewhere, and belongs to no machine of ours
const TYPES_CARRIED = ['docker', 'shell'];

// What a docker service's compose.yaml says, when it has one
const DOCKER_FIELDS_OF_COMPOSE = ['image', 'env', 'volumes', 'run_args', 'args', 'network', 'init', 'folders'];

// A `#` in front of a name in a service's remotes asks for a tag instead of one machine
const TAG_MARK = '#';
const RE_TAG = /^[a-z0-9][a-z0-9_-]*$/;

const PUBLISH_FIELDS = ['host', 'hosts', 'port', 'strip_prefix'];

// A handover address is an ordinary http address, with a path at most
const RE_REDIRECT = /^https?:\/\/[^\s/]+(\/[^\s?#]*)?$/;

// A database an app picks: a server of the Databases page, a database in it (a sample's may have
// capitals, Chinook), and the variable it fills
const RE_DATABASE_SERVER = /^[a-z][a-z0-9-]{0,39}$/;
const RE_DATABASE_NAME = /^[A-Za-z][A-Za-z0-9_]{0,63}$/;
const RE_ENV_NAME = /^[A-Za-z_][A-Za-z0-9_]*$/;
// The system's own folders, which no app is given
const FOLDERS_REFUSED = ['/bin', '/boot', '/dev', '/etc', '/lib', '/lib32', '/lib64', '/proc', '/run', '/sbin', '/sys', '/usr', '/var/lib/serviceman'];

// Raw serviceman.json -> the config the server runs on: defaults applied, paths absolute, durations in ms
function config_from_json(json, base_dir)
{
    const listen = json.listen || {};
    const control = json.control || {};
    const defaults = json.defaults || {};
    const out = {
        base_dir,
        listen: {
            host: listen.host || DEFAULT_LISTEN_HOST,
            // Zero is a port: it means whichever one is free, and it must survive the default
            port: (listen.port === undefined) ? DEFAULT_LISTEN_PORT : listen.port,
            socket: socket_from_json(listen.socket, 'listen.socket', base_dir),
            socket_mode: mode_from_json(listen.socket_mode, 'listen.socket_mode'),
        },
        control: {
            host: (control.host === undefined) ? DEFAULT_CONTROL_HOST : control.host,
            port: (control.port === undefined) ? DEFAULT_CONTROL_PORT : control.port,
            bind: control.bind || DEFAULT_CONTROL_BIND,
            socket: socket_from_json(control.socket, 'control.socket', base_dir),
            socket_mode: mode_from_json(control.socket_mode, 'control.socket_mode'),
            exposed: control.exposed === true,
            names: names_from_json(control.names, 'control.names'),
            shell: control.shell !== false,
        },
        // A machine that dials in with an older agent than this host serves is asked to fetch
        // the current one. `false` leaves every machine as it is, to be updated by hand.
        agent_update: json.agent_update !== false,
        join: join_from_json(json.join, 'join'),
        // Where the remotes send their lines, when they send them anywhere
        logline: logline_from_json(json.logline, 'logline'),

        remotes: remotes_from_json(json.remotes, 'remotes'),
        // A port or a socket on one machine, answered on another, through both links
        forwards: forwards_from_json(json.forwards, 'forwards'),
        // A folder of one machine, mounted on another, through both links
        mounts: mounts_from_json(json.mounts, 'mounts'),
        // A page of apps put together by hand, answered by localhost on the machines it is on
        boards: boards_from_json(json.boards, 'boards'),
        services: [],
        // What k6 is sent at, and from where
        load_tests: load_tests_from_json(json.load_tests, 'load_tests'),
        // The policy every service starts from, as the config has it: laid under each one's own
        // here, and shown in a service's settings where it says nothing itself
        defaults,
        // The apps sent to serviceman: the domain each is named under, and their own ports
        apps: apps_from_json(json.apps, 'apps', (listen.port === undefined) ? DEFAULT_LISTEN_PORT : listen.port),
    };
    const service_defaults = defaults;
    if (Array.isArray(json.services) === false) {
        throw new Error('services: an array of service definitions is required');
    }
    const names = [];
    const claims = [];
    for (let i = 0; i < json.services.length; i++) {
        const service = service_from_json(json.services[i], service_defaults, base_dir, `services[${i}]`);
        for (const name of service.remotes) {
            if (name.startsWith(TAG_MARK)) {
                // A tag is not checked against the config: a machine says what it is when it
                // connects, so a tag nothing carries today may be carried an hour from now. The
                // boot says which tags nothing answers yet, and a service with no machine waits
                // instead of failing to load.
                continue;
            }
            if (out.remotes.some(v => v.name === name) === false) {
                throw new Error(`services[${i}].remotes: no remote named ${JSON.stringify(name)} is in the config`);
            }
        }
        if (names.includes(service.name)) {
            throw new Error(`services[${i}].name: ${JSON.stringify(service.name)} is used twice`);
        }
        for (const route of service.routes) {
            const claim = `${route.host}${route.path}`;
            if (claims.includes(claim)) {
                throw new Error(`services[${i}].publish.host: ${JSON.stringify(claim)} is used twice`);
            }
            if ((out.control.host !== null) && (route.host === out.control.host)) {
                throw new Error(`services[${i}].publish.host: ${JSON.stringify(route.host)} is the control page hostname`);
            }

            claims.push(claim);
        }
        names.push(service.name);
        out.services.push(service);
    }
    // A service's own wall is another service of the config, asked before it on every request:
    // one named that nobody has would be a wall nobody could ask, which lets nothing through
    for (const service of out.services) {
        if ((service.auth !== null) && (names.includes(service.auth) === false)) {
            throw new Error(`services: ${JSON.stringify(service.name)} is behind ${JSON.stringify(service.auth)}, and no service has that name`);
        }
        if (service.auth === service.name) {
            throw new Error(`services: ${JSON.stringify(service.name)} is behind itself — a wall and what it guards are two services`);
        }
    }

    // The wall apps.auth names stands in front of the page of apps and of every app with no wall
    // of its own, one sent tomorrow too: each takes it here, marked as the one of every app, so every
    // way to an app asks it (its names, its own port, a door, a websocket). The wall itself is
    // never put behind itself, an app though it may be.
    if (out.apps.auth !== null) {
        if (names.includes(out.apps.auth) === false) {
            throw new Error(`apps.auth: every app is behind ${JSON.stringify(out.apps.auth)}, and no service has that name`);
        }
        for (const service of out.services) {
            if (service_is_app(service) && (service.auth === null) && (service.name !== out.apps.auth)) {
                service.auth = out.apps.auth;
                service.auth_from = 'apps';
            }
        }
    }
    // A door says which service answers each of its names, and may name a wall to ask before
    // anything is answered at all. Neither can be a service that is not in the config: a rule
    // naming one is a rule nothing could ever act on. "*" is the service whose own address the
    // name is, whichever that is when a visitor asks: one rule for every app under a domain.
    for (const remote of out.remotes) {
        for (const host of Object.keys(remote.inbound)) {
            const rule = remote.inbound[host];
            const label = `remotes: ${JSON.stringify(remote.name)} answers ${JSON.stringify(host)}`;
            if ((rule.service !== '*') && (names.includes(rule.service) === false)) {
                throw new Error(`${label} with the service ${JSON.stringify(rule.service)}, and no service has that name`);
            }
            if ((rule.auth !== null) && (names.includes(rule.auth) === false)) {
                throw new Error(`${label} behind ${JSON.stringify(rule.auth)}, and no service has that name`);
            }
            if (rule.auth === rule.service) {
                throw new Error(`${label} behind itself — a wall and what it guards are two services`);
            }
        }
    }
    for (let i = 0; i < out.forwards.length; i++) {
        for (const side of ['from', 'to']) {
            // serviceman itself is no remote of its own config
            if (out.forwards[i][side].here) {
                continue;
            }
            const name = out.forwards[i][side].remote;
            if (out.remotes.some(v => v.name === name) === false) {
                throw new Error(`forwards[${i}].${side}.remote: no remote named ${JSON.stringify(name)} is in the config`);
            }
        }
        // A forward part of a service nobody has would go with nothing, and be shown nowhere
        const service = out.forwards[i].service;
        if ((service !== null) && (names.includes(service) === false)) {
            throw new Error(`forwards[${i}].service: no service named ${JSON.stringify(service)} is in the config`);
        }
    }
    for (let i = 0; i < out.mounts.length; i++) {
        for (const side of ['from', 'to']) {
            // serviceman itself is no remote of its own config
            if (out.mounts[i][side].here) {
                continue;
            }
            const name = out.mounts[i][side].remote;
            if (out.remotes.some(v => v.name === name) === false) {
                throw new Error(`mounts[${i}].${side}.remote: no remote named ${JSON.stringify(name)} is in the config`);
            }
        }
    }
    // A board is on machines that are in the config and shows services that are; on one machine
    // each name under .localhost is one thing, a board or an app, whichever board it comes from
    const on_machine = {};
    for (let i = 0; i < out.boards.length; i++) {
        const board = out.boards[i];
        for (const name of board.machines) {
            if (out.remotes.some(v => v.name === name) === false) {
                throw new Error(`boards[${i}].machines: no remote named ${JSON.stringify(name)} is in the config`);
            }
        }
        for (const name of board.apps) {
            if (names.includes(name) === false) {
                throw new Error(`boards[${i}].apps: no service named ${JSON.stringify(name)} is in the config`);
            }
        }
        for (const machine of board.machines) {
            const taken = on_machine[machine] || (on_machine[machine] = {});
            const mine = [[board.name, `the board ${board.name}`], ...board.apps.map(v => [v.replace(/_/g, '-'), `the app ${v}`])];
            for (const [label, what] of mine) {
                if ((taken[label] !== undefined) && (taken[label] !== what)) {
                    throw new Error(`boards[${i}]: on ${machine}, ${label}.localhost is ${taken[label]} and ${what} at once`);
                }
                taken[label] = what;
            }
        }
    }
    for (let i = 0; i < out.load_tests.length; i++) {
        const test = out.load_tests[i];
        if (names.includes(test.service) === false) {
            throw new Error(`load_tests[${i}].service: no service named ${JSON.stringify(test.service)} is in the config`);
        }
        if (out.remotes.some(v => v.name === test.remote) === false) {
            throw new Error(`load_tests[${i}].remote: no remote named ${JSON.stringify(test.remote)} is in the config`);
        }
    }
    return out;
}

// {"domain": "apps.example.com"}: an app sent as notes answers on notes.apps.example.com.
// With auth, the page of apps and every app with no wall of its own stand behind that service.
// Without one it is named the way the New service form names one: after the control page's.
// With dns, serviceman answers the domain's names on that UDP port, each with address, or with
// this machine's tailnet address where address is left out (apps_dns_start).
//
// Every app has a port of its own as well, from `ports` up, kept for it (app_ports_here):
// serviceman.tail1234.ts.net:3101 opens it from the tailnet with no name to set up. null gives
// none; 0 gives each one whichever port is free, as a listen.port of 0 does, and is the default
// beside one.
//
// While tailscale gives no certificate those ports answer http, and serviceman says so on Services,
// Addresses, Health and the page of apps. http_said false says it on the Tailscale page alone.
//
//     {domain, dns, address, ports, auth, http_said}   null for each one not given; http_said
//                                                      true unless false is given
function apps_from_json(json, label, listen_port)
{
    const ports = (listen_port === 0) ? 0 : DEFAULT_APP_PORTS;
    if ((json === undefined) || (json === null)) {
        return {domain: null, dns: null, address: null, ports, auth: null, http_said: true};
    }
    if ((typeof json !== 'object') || Array.isArray(json)) {
        throw new Error(`${label}: an object is required — {"domain": "apps.example.com"}`);
    }
    const out = {domain: null, dns: null, address: null, ports, auth: auth_from_json(json.auth, `${label}.auth`), http_said: true};
    if (json.ports !== undefined) {
        if ((json.ports !== null) && ((Number.isInteger(json.ports) === false) || (json.ports < 0) || (json.ports > 65535))) {
            throw new Error(`${label}.ports: the first of the apps' own ports is required, 3400, or null for none (got ${JSON.stringify(json.ports)})`);
        }
        out.ports = json.ports;
    }
    if (json.http_said !== undefined) {
        if (typeof json.http_said !== 'boolean') {
            throw new Error(`${label}.http_said: true, the apps' tailnet links said to be http wherever they are shown, or false, on the Tailscale page alone (got ${JSON.stringify(json.http_said)})`);
        }
        out.http_said = json.http_said;
    }
    if ((json.domain !== undefined) && (json.domain !== null)) {
        if ((typeof json.domain !== 'string') || (json.domain !== json.domain.toLowerCase()) || (/^[a-z0-9.-]+$/.test(json.domain) === false) || json.domain.startsWith('.') || json.domain.endsWith('.')) {
            throw new Error(`${label}.domain: a lowercase domain, no port and no path, is required (got ${JSON.stringify(json.domain)})`);
        }
        out.domain = json.domain;
    }
    if ((json.dns !== undefined) && (json.dns !== null)) {
        if ((Number.isInteger(json.dns) === false) || (json.dns < 0) || (json.dns > 65535)) {
            throw new Error(`${label}.dns: the UDP port the domain's names are answered on is required, 53 (got ${JSON.stringify(json.dns)})`);
        }
        if (out.domain === null) {
            throw new Error(`${label}.dns: names are answered for the apps domain, and there is none: give "domain" too`);
        }
        out.dns = json.dns;
    }
    if ((json.address !== undefined) && (json.address !== null)) {
        if ((typeof json.address !== 'string') || (/^\d{1,3}(\.\d{1,3}){3}$/.test(json.address) === false) || json.address.split('.').some(v => Number(v) > 255)) {
            throw new Error(`${label}.address: the IPv4 address the names lead to is required, 100.64.0.20 (got ${JSON.stringify(json.address)})`);
        }
        out.address = json.address;
    }
    return out;
}

// Where a service may run, in the order it is tried: a machine by name, or `#tag` for every
// machine carrying that tag. A container and a program run on a machine with an agent, so each
// names at least one. Something already running names none — or the one machine it already
// runs on, when it is reached through that machine's link.
function remotes_from_service(json, label)
{
    if ((json.type === 'files') && ((json.remotes !== undefined) || (json.remote !== undefined))) {
        throw new Error(`${label}.remote: a folder of files is served by serviceman itself; it names no machine`);
    }
    if ((json.remotes === undefined) && (json.remote === undefined)) {
        if (TYPES_CARRIED.includes(json.type)) {
            throw new Error(`${label}.remotes: a ${json.type} service runs on a machine with an agent — name one, or a #tag`);
        }
        return [];
    }
    if (TYPES_CARRIED.includes(json.type) === false) {
        if ((json.remotes !== undefined) || (typeof json.remote !== 'string') || (json.remote === '') || json.remote.startsWith(TAG_MARK)) {
            throw new Error(`${label}.remote: an external service runs where it already runs — name the one machine it is on as "remote", or none for this one`);
        }
        return [json.remote];
    }
    if ((json.remote !== undefined) && (json.remotes !== undefined)) {
        throw new Error(`${label}.remotes: write one of "remote" or "remotes", not both`);
    }
    const out = (json.remote === undefined) ? json.remotes : [json.remote];
    if ((Array.isArray(out) === false) || (out.length === 0)) {
        throw new Error(`${label}.remotes: a list of remote names is required, in the order they are tried`);
    }
    for (const name of out) {
        if ((typeof name !== 'string') || (name === '')) {
            throw new Error(`${label}.remotes: a remote name is a non-empty string (got ${JSON.stringify(name)})`);
        }
        if (name.startsWith(TAG_MARK) && (RE_TAG.test(name.slice(TAG_MARK.length)) === false)) {
            throw new Error(`${label}.remotes: a tag is lowercase letters, digits, - and _ (got ${JSON.stringify(name)})`);
        }
    }
    if (new Set(out).size !== out.length) {
        throw new Error(`${label}.remotes: the same remote is named twice`);
    }
    return out;
}

// A door's socket file, its path read from the config's own folder. No socket is said by
// leaving the key out, or by null, as the docs' whole file says it.
function socket_from_json(json, label, base_dir)
{
    if ((json === undefined) || (json === null)) {
        return null;
    }
    if ((typeof json !== 'string') || (json === '')) {
        throw new Error(`${label}: a path to a socket file is required, or null for none (got ${JSON.stringify(json)})`);
    }
    return path.resolve(base_dir, json);
}

// Who may open the socket file is who may reach the control page through it, so the mode is
// as narrow as a private key by default
function mode_from_json(json, label)
{
    if (json === undefined) {
        return DEFAULT_SOCKET_MODE;
    }
    const out = parseInt(String(json), 8);
    if ((Number.isInteger(out) === false) || (out < 0) || (out > 0o777)) {
        throw new Error(`${label}: a file mode like "0600" is required (got ${JSON.stringify(json)})`);
    }
    return out;
}

// The other names the control page may be asked by, when something in front renames it
function names_from_json(json, label)
{
    if (json === undefined) {
        return [];
    }
    if (Array.isArray(json) === false) {
        throw new Error(`${label}: an array of hostnames is required`);
    }
    for (const item of json) {
        if ((typeof item !== 'string') || (item !== item.toLowerCase()) || (item === '')) {
            throw new Error(`${label}: a lowercase hostname is required (got ${JSON.stringify(item)})`);
        }
    }
    return json;
}

function service_from_json(json, service_defaults, base_dir, label)
{
    assert_publish_used(json, label);
    const publish = json.publish || {};
    const out = {
        name: String(json.name || ''),
        type: String(json.type || ''),
        remotes: remotes_from_service(json, label),
        hosts: hosts_from_json(json, publish, label),
        cwd: null,
        routes: [],
        strip_prefix: publish.strip_prefix === true,
        redirect: redirect_from_json(json.redirect, `${label}.redirect`),
        title: json.title || json.name || '',
        policy: policy_from_json(json.policy || {}, service_defaults, `${label}.policy`),
        // The wall it stands behind wherever it is asked: on serviceman's own door, on every
        // machine's, through a websocket. A door's rule may name a wall too; this one holds
        // whichever way a visitor comes.
        auth: auth_from_json(json.auth, `${label}.auth`),
        // A store for each user its wall signs in, a CouchDB of the Databases page, at /_couch
        // on the app's own address: the agent at the door of that CouchDB's machine answers it
        store: store_from_json(json.store, `${label}.store`),
    };
    out.routes = routes_from_hosts(out.hosts);
    if ((out.type === 'docker') && (json.cwd !== undefined)) {
        docker_folder_from_json(json, out, publish, label);
    }
    else if (out.type === 'docker') {
        out.image = json.image;
        out.port = publish.port;
        out.env = json.env || {};
        out.volumes = volumes_from_json(json.volumes, base_dir, `${label}.volumes`, out.name);
        out.run_args = json.run_args || [];
        out.args = json.args || [];
        out.network = json.network || null;
        // docker's own init as pid 1, unless the image insists on being pid 1 itself — an
        // s6-overlay image quits at once when it is not
        out.init = json.init !== false;
        out.databases = databases_from_json(json.databases, `${label}.databases`);
        out.folders = folders_from_json(json.folders, `${label}.folders`, out.databases);
    }
    if (out.type === 'shell') {
        out.command = json.command;
        out.argv = Array.isArray(json.argv) ? json.argv : null;
        out.port = (publish.port === undefined) ? null : publish.port;
        out.lifecycle = lifecycle_from_json(json.lifecycle, `${label}.lifecycle`);
        // The environment the lines run in. Without one they run on the machine itself; with
        // one they run inside it, with the program's folder mounted at /app.
        out.image = (json.image === undefined) ? null : String(json.image);
        // Who it runs as inside that image: `node:node` for a node image, `1000:1000` for a
        // number. Without one, the user running serviceman or the agent, by number.
        out.user = (json.user === undefined) ? null : String(json.user);

        // What of its machine that image's container is given beside the folder: ['/dev/kvm', 'gpu']
        out.devices = devices_from_json(json.devices, `${label}.devices`);
        assert_gpu_off(out, json, label);

        // Storage, for a program that keeps something. It lives on one machine, which is why
        // a service with a volume may name only one.
        out.volumes = volumes_from_json(json.volumes, base_dir, `${label}.volumes`, out.name);
        // As written, and resolved by the agent on the machine that runs it, against its own
        // home. A program that installs itself gets a folder of its own without being told,
        // because there is nowhere else it could go.
        out.cwd = (json.cwd === undefined) ? cwd_default(out) : String(json.cwd);
        // A folder serviceman chose is a folder the agent may take away again. One that was
        // named in the config belongs to whoever named it, and is never removed.
        out.cwd_made = (json.cwd === undefined) && (out.lifecycle.install !== null);
        out.env = json.env || {};
        out.databases = databases_from_json(json.databases, `${label}.databases`);
        out.folders = folders_from_json(json.folders, `${label}.folders`, out.databases);
    }
    if (out.type === 'external') {
        if (publish.port !== undefined) {
            throw new Error(`${label}.publish.port: an external service answers where "upstream" says; nothing here has a port inside`);
        }
        // host:port. http://host:port says the same and is read as it; anything more — https, a
        // path — would be taken for part of the host, and is refused
        const bare = (typeof json.upstream === 'string') ? json.upstream.trim().replace(/^http:\/\/([^/\s]+)\/?$/, '$1') : json.upstream;
        if ((typeof bare === 'string') && /[/\s]/.test(bare)) {
            throw new Error(`${label}.upstream: where it already answers, as host:port — plain http, no path (got ${JSON.stringify(json.upstream)})`);
        }
        out.upstream = (json.socket === undefined) ? upstream_from_text(bare) : upstream_socket(json, label);
        // Nothing here starts it or stops it; it is already running, wherever it runs
        out.policy.start = 'always';
        out.policy.stop_after_idle_ms = null;
    }
    if (out.type === 'files') {
        if (publish.port !== undefined) {
            throw new Error(`${label}.publish.port: a folder of files is served by serviceman itself; nothing in it listens on a port`);
        }
        // Where its files are, read from the config's own folder; null is apps/<name> in
        // serviceman's state folder, where an app sent to serviceman is kept
        out.folder = ((json.folder === undefined) || (json.folder === null)) ? null : path.resolve(base_dir, String(json.folder));

        // The repository on GitHub they were taken from, and Update takes them from again
        // (app_github_put); null for files that came another way, and for a folder the config
        // names: it is the owner's own, and Update would put the repository in its place
        out.github = (out.folder === null) ? github_from_json(json.github, `${label}.github`) : null;

        // Nothing runs: serviceman reads the files the moment they are asked for
        out.policy.start = 'always';
        out.policy.stop_after_idle_ms = null;
    }
    if (service_version_folder(out) !== null) {
        // The repository Update takes its new versions from (service_github_replace)
        out.github = github_from_json(json.github, `${label}.github`);
    }
    if (out.redirect !== null) {
        if (TYPES_CARRIED.includes(out.type) === false) {
            throw new Error(`${label}.redirect: only a service serviceman starts can be woken and handed over — a ${out.type} service has nothing to wake`);
        }
        // Nobody comes back this way once the visitor is on the other address, so an idle clock
        // would be counting the wrong thing. It is off unless this service asks for one itself,
        // and then it means "this long after the last visitor came through the front door".
        if ((json.policy === undefined) || (json.policy.stop_after_idle === undefined)) {
            out.policy.stop_after_idle_ms = null;
        }
    }
    assert_devices_used(out, json, label);
    assert_service_valid(out, label);
    return out;
}

// A device is put in the container of a program run in an image: where there is none it would be
// asked for and never given
function assert_devices_used(service, json, label)
{
    if ((json.devices === undefined) || (json.devices === null) || (Array.isArray(json.devices) && (json.devices.length === 0))) {
        return;
    }
    if (service.type === 'docker') {
        throw new Error(`${label}.devices: a docker service names its devices to docker itself, in run_args ("--device", "/dev/kvm") or in its compose file`);
    }
    if ((service.type !== 'shell') || (service.image === null)) {
        throw new Error(`${label}.devices: only a program run in an image is given a device of its machine`);
    }
}

// "gpu": false keeps the video card from an app whatever its versions ask for (service_gpu_give), and
// says nothing else: what gives it the card is its devices
function assert_gpu_off(service, json, label)
{
    if ((json.gpu === undefined) || (json.gpu === null)) {
        return;
    }
    if ((json.gpu !== false) || service.devices.includes('gpu')) {
        throw new Error(`${label}.gpu: false keeps the video card from it, and "gpu" in its devices asks for one: the one or the other (got ${JSON.stringify(json.gpu)})`);
    }
}

// A docker service kept as a folder on its machine: its compose.yaml says what runs, with what
// and how; the config says only where the folder is, the port it answers on and its address.
// What a compose.yaml says is refused here, so one thing is never written in two places. The
// databases picked in its Data tab are kept here, as an image's are: serviceman writes them
// into the folder at every start (docker_folder_databases_put).
function docker_folder_from_json(json, out, publish, label)
{
    for (const key of DOCKER_FIELDS_OF_COMPOSE) {
        if (json[key] !== undefined) {
            throw new Error(`${label}.${key}: a docker service from a folder has it in its compose file`);
        }
    }
    out.cwd = String(json.cwd);
    out.image = null;
    out.port = publish.port;
    out.env = {};
    out.volumes = [];
    out.run_args = [];
    out.args = [];
    out.network = null;
    out.init = true;
    out.databases = databases_from_json(json.databases, `${label}.databases`);
    out.folders = [];
}

// The address of a repository on GitHub, or of a folder in it, written one way whichever way it was
// given; null for none
function github_from_json(json, label)
{
    if ((json === undefined) || (json === null)) {
        return null;
    }
    const given = github_address_parse(json);
    if (given === null) {
        throw new Error(`${label}: a repository on GitHub, like https://github.com/you/games (got ${JSON.stringify(json)})`);
    }
    return given.address;
}

// The store for each user an app picked in its Data tab: {server}, a CouchDB of the Databases
// page, or null for none. Whether it is there and up is said by the door: the servers are
// serviceman's state, not the config's.
function store_from_json(json, label)
{
    if ((json === undefined) || (json === null)) {
        return null;
    }
    if ((typeof json !== 'object') || (typeof json.server !== 'string') || (RE_DATABASE_SERVER.test(json.server) === false)) {
        throw new Error(`${label}: a CouchDB of the Databases page, like {"server": "couchdb-1"} (got ${JSON.stringify(json)})`);
    }
    return {server: json.server};
}

// The databases an app picked in its Data tab, each one variable of its env at every start:
// [{server, database, env}], a server of the Databases page and a database in it. Whether they
// are there is said at its start: the servers are serviceman's state, not the config's.
function databases_from_json(json, label)
{
    if ((json === undefined) || (json === null)) {
        return [];
    }
    if (Array.isArray(json) === false) {
        throw new Error(`${label}: a list of {server, database, env} (got ${JSON.stringify(json)})`);
    }
    const names = new Set();
    return json.map(function (item, i) {
        const at = `${label}[${i}]`;
        if ((item === null) || (typeof item !== 'object') || (typeof item.server !== 'string') || (typeof item.database !== 'string') || (RE_DATABASE_SERVER.test(item.server) === false) || (RE_DATABASE_NAME.test(item.database) === false)) {
            throw new Error(`${at}: a server of the Databases page and a database in it, like {"server": "mysql-1", "database": "sakila"} (got ${JSON.stringify(item)})`);
        }
        const env = (item.env === undefined) ? 'DATABASE_URL' : String(item.env);
        if (RE_ENV_NAME.test(env) === false) {
            throw new Error(`${at}.env: a variable's name, letters, digits and _, like DATABASE_URL (got ${JSON.stringify(item.env)})`);
        }
        if (names.has(env)) {
            throw new Error(`${at}.env: ${env} is filled by another database of it already`);
        }
        names.add(env);
        return {server: item.server, database: item.database, env};
    });
}

// The devices of its machine a program is given, each once; [] for none
function devices_from_json(json, label)
{
    if ((json === undefined) || (json === null)) {
        return [];
    }
    const known = program_devices.DEVICES;
    if ((Array.isArray(json) === false) || json.some(v => (known.includes(v) === false))) {
        throw new Error(`${label}: a list with ${known.join(' or ')} in it, and no other device (got ${JSON.stringify(json)})`);
    }
    return Array.from(new Set(json));
}

// The folders an app picked in its Data tab, each one variable of its env at every start:
// [{path, env}], path null for a folder kept for it on its machine, or a folder of that machine,
// absolute, never one of the system's own. A variable a database of it fills is refused.
function folders_from_json(json, label, databases)
{
    if ((json === undefined) || (json === null)) {
        return [];
    }
    if (Array.isArray(json) === false) {
        throw new Error(`${label}: a list of {path, env}, path null for a folder kept for it (got ${JSON.stringify(json)})`);
    }
    const names = new Set(databases.map(v => v.env));
    return json.map(function (item, i) {
        const at = `${label}[${i}]`;
        if ((item === null) || (typeof item !== 'object')) {
            throw new Error(`${at}: {path, env}, path null for a folder kept for it (got ${JSON.stringify(item)})`);
        }
        const where = ((item.path === undefined) || (item.path === null)) ? null : item.path;
        const why = (where === null) ? null : folder_path_refusal(where);
        if (why !== null) {
            throw new Error(`${at}.path: ${why} (got ${JSON.stringify(item.path)})`);
        }
        const env = (item.env === undefined) ? 'FILES_DIR' : String(item.env);
        if (RE_ENV_NAME.test(env) === false) {
            throw new Error(`${at}.env: a variable's name, letters, digits and _, like FILES_DIR (got ${JSON.stringify(item.env)})`);
        }
        if (names.has(env)) {
            throw new Error(`${at}.env: ${env} is filled by another of its databases or folders already`);
        }
        names.add(env);
        return {path: where, env};
    });
}

// Why a folder of a machine cannot be an app's, or null: a full path, none of the system's own
function folder_path_refusal(where)
{
    if ((typeof where !== 'string') || (where.startsWith('/') === false) || (path.posix.normalize(where) !== where) || (where.length > 1 && where.endsWith('/'))) {
        return 'a folder of its machine is a full path, like /srv/photos';
    }
    if ((where === '/') || FOLDERS_REFUSED.some(v => (where === v) || where.startsWith(`${v}/`))) {
        return 'a folder of the system\'s own: an app gets a folder of its own, like /srv/photos';
    }
    return null;
}

// The name of the service a service stands behind, or null for none
function auth_from_json(json, label)
{
    if ((json === undefined) || (json === null) || (json === '')) {
        return null;
    }
    if (typeof json !== 'string') {
        throw new Error(`${label}: the name of the service that stands in front of it — an authwall (got ${JSON.stringify(json)})`);
    }
    return json;
}

// Where the visitor is sent once the service is up. The address here wakes it; the address there
// is the one the service knows itself by, which is where its cookies and its OAuth callback
// belong — so a session made on it keeps working.
function redirect_from_json(json, label)
{
    if ((json === undefined) || (json === null) || (json === false)) {
        return null;
    }
    if ((typeof json !== 'string') || (RE_REDIRECT.test(json) === false)) {
        throw new Error(`${label}: an http address is required, like "http://localhost:8090" (got ${JSON.stringify(json)})`);
    }
    return json.replace(/\/+$/, '');
}

function cwd_default(service)
{
    // Its name and a suffix of its own: the folder it lands in already says whose it is, and
    // the suffix says this exact one is serviceman's — nothing a person makes by hand will
    // ever be it. The suffix follows the name, so it is the same folder tomorrow: a folder
    // that moved when the install line changed would be a folder `update` could not find.
    if (service.lifecycle.install === null) {
        return null;
    }
    return `${service.name}.${program_mark(service.name).slice(0, 8)}`;
}

function policy_from_json(json, defaults, label)
{
    const instances = Object.assign({}, defaults.instances, json.instances);
    const warmup = Object.assign({}, defaults.warmup, json.warmup);
    return {
        start: first_defined(json.start, defaults.start, 'on_demand'),
        stop_after_idle_ms: duration_ms_from_text(first_defined(json.stop_after_idle, defaults.stop_after_idle, DEFAULT_STOP_AFTER_IDLE), `${label}.stop_after_idle`),
        start_timeout_ms: duration_ms_from_text(first_defined(json.start_timeout, defaults.start_timeout, DEFAULT_START_TIMEOUT), `${label}.start_timeout`),
        // How long it is given to stop by itself before it is made to. Unset, each kind keeps
        // its own: ten seconds for a container, which is what docker gives, and five for a
        // program. A service that flushes something to disk on the way out wants more; one
        // that drops the signal on the floor wants less, and wants fixing.
        stop_timeout_ms: duration_ms_from_text(first_defined(json.stop_timeout, defaults.stop_timeout, null), `${label}.stop_timeout`),
        // How many starts in a row may fail before serviceman stops trying. A service that is
        // broken or unconfigured never starts, and asking it again on every request only
        // repeats the work — a clone, an install — and the failure.
        start_tries: first_defined(json.start_tries, defaults.start_tries, DEFAULT_START_TRIES),
        request_timeout_ms: duration_ms_from_text(first_defined(json.request_timeout, defaults.request_timeout, DEFAULT_REQUEST_TIMEOUT), `${label}.request_timeout`),
        scale_down_after_ms: duration_ms_from_text(first_defined(json.scale_down_after, defaults.scale_down_after, DEFAULT_SCALE_DOWN_AFTER), `${label}.scale_down_after`),
        instances: {
            min: first_defined(instances.min, 0),
            max: first_defined(instances.max, 1),
        },
        restart: first_defined(json.restart, defaults.restart, DEFAULT_RESTART),
        concurrency: concurrency_from_json(first_defined(json.concurrency, defaults.concurrency, null)),
        prepull: first_defined(json.prepull, defaults.prepull, true) !== false,
        autoscale: autoscale_from_json(first_defined(json.autoscale, defaults.autoscale, null), `${label}.autoscale`),
        warmup: {
            queue: first_defined(warmup.queue, 1),
            wait_ms: duration_ms_from_text(first_defined(warmup.wait, DEFAULT_WARMUP_WAIT), `${label}.warmup.wait`),
        },
    };
}

// The pool grows and shrinks by itself when this is written, and only then. `busy` is the share
// of the pool that is working — requests in flight over what the copies can take at once — so
// 0.7 means "start another when the pool is seven tenths full and stays there".
function autoscale_from_json(json, label)
{
    if ((json === null) || (json === undefined) || (json === false)) {
        return null;
    }
    if (typeof json !== 'object') {
        throw new Error(`${label}: a set of thresholds is required`);
    }
    const out = {
        busy_up: share_from_json(first_defined(json.busy_up, DEFAULT_BUSY_UP), `${label}.busy_up`),
        busy_down: share_from_json(first_defined(json.busy_down, DEFAULT_BUSY_DOWN), `${label}.busy_down`),
        up_for_ms: duration_ms_from_text(first_defined(json.up_for, DEFAULT_UP_FOR), `${label}.up_for`),
        down_for_ms: duration_ms_from_text(first_defined(json.down_for, DEFAULT_DOWN_FOR), `${label}.down_for`),
        cool_down_ms: duration_ms_from_text(first_defined(json.cool_down, DEFAULT_COOL_DOWN), `${label}.cool_down`),
    };
    if (out.busy_down >= out.busy_up) {
        throw new Error(`${label}.busy_down: it must be under busy_up (${out.busy_up}), or the pool would grow and shrink on the same number`);
    }
    return out;
}

function share_from_json(value, label)
{
    const out = Number(value);
    if ((Number.isFinite(out) === false) || (out <= 0) || (out > 1)) {
        throw new Error(`${label}: a share of the pool between 0 and 1 is required (got ${JSON.stringify(value)})`);
    }
    return out;
}

function concurrency_from_json(value)
{
    if (value === false) {
        return null;
    }
    return value;
}

function first_defined()
{
    for (const value of arguments) {
        if (value !== undefined) {
            return value;
        }
    }
    return undefined;
}

// "tools.example.com/pdf" -> the hostname and the path prefix it claims; "/" and "" both mean the root
function routes_from_hosts(hosts)
{
    const out = [];
    for (const text of hosts) {
        const at = text.indexOf('/');
        if (at === -1) {
            out.push({host: text, path: ''});
            continue;
        }
        out.push({host: text.slice(0, at), path: text.slice(at).replace(/\/+$/, '')});
    }
    return out;
}

function hosts_from_json(json, publish, label)
{
    if (typeof publish.host === 'string') {
        return [publish.host];
    }
    if (Array.isArray(publish.hosts)) {
        return publish.hosts;
    }
    // A program that serves no port answers nowhere, and needs no address
    if (json.type === 'shell') {
        return [];
    }
    throw new Error(`${label}.publish.host: a hostname (or a hosts array) is required`);
}

// Where a service is answered lives in one place, apart from how it is run
function assert_publish_used(json, label)
{
    for (const name of PUBLISH_FIELDS) {
        if (json[name] !== undefined) {
            throw new Error(`${label}.${name}: ${name} lives inside "publish" — {"publish": {"host": "example.com", "port": 8080}}`);
        }
    }
    if ((json.publish !== undefined) && ((typeof json.publish !== 'object') || (json.publish === null) || Array.isArray(json.publish))) {
        throw new Error(`${label}.publish: an object is required — {"host": "example.com", "port": 8080}`);
    }
}

// An app that listens on a socket file instead of a port: "socket": "~/agency.sock" on the
// machine "remote" names, from / or ~/, ~ being the home of the agent's user there; on
// serviceman's own side, with no machine, a path inside serviceman's state folder too
// ("sockets/va.sock" is data/sockets/va.sock), as a forward's socket that lands here is.
// Requests go into it the way a forward's connections go. host and port are what the request
// says it was sent to; nothing dials them.
function upstream_socket(json, label)
{
    if (json.upstream !== undefined) {
        throw new Error(`${label}.socket: an external service answers at "upstream" or on "socket", not both`);
    }
    const socket = (typeof json.socket === 'string') ? json.socket.trim() : '';
    const machine = (json.remote !== undefined) || (Array.isArray(json.remotes) && (json.remotes.length > 0));
    if (machine && (socket.startsWith('/') === false) && (socket.startsWith('~/') === false)) {
        throw new Error(`${label}.socket: the path of the socket file its app listens on there, from / or from ~/ (got ${JSON.stringify(json.socket)})`);
    }
    if ((socket === '') || socket.includes('\0')) {
        throw new Error(`${label}.socket: the path of the socket file its app listens on (got ${JSON.stringify(json.socket)})`);
    }
    return {host: 'localhost', port: 80, socket};
}

module.exports = config_from_json;
