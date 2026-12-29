const module_mount_of = require('./module_mount_of');
const route_param = require('./route_param');
const token_line_said = require('./token_line_said');

// What each request a token may make does, as its history says it: `did` the words, `what` the
// thing it was done to, from what the address holds. Those of serviceman's own routes first,
// each with its address whole; then those of the modules, by the module and what comes after
// its base.
//
//     what({found, query, asked})   found the groups of `re`, query the address's, asked the
//                                   fields kept of the body (token_use_asked)
const ROUTES = [
    {method: 'GET', re: /^\/api\/v1\/status$/, did: 'read the status'},
    {method: 'GET', re: /^\/api\/v1\/remotes\/[^/]+\/metrics$/, did: 'read the charts'},
    {method: 'GET', re: /^\/api\/v1\/remotes\/[^/]+\/uptime$/, did: 'read the uptime'},
    {method: 'GET', re: /^\/api\/v1\/remotes\/[^/]+\/ports$/, did: 'read the ports'},
    {method: 'PUT', re: /^\/api\/v1\/services\/([^/]+)\/zip$/, did: 'send a new version', what: v => route_param(v.found[1])},
    {method: 'PUT', re: /^\/api\/v1\/apps\/([^/]+)$/, did: 'send the app', what: v => route_param(v.found[1])},
    {method: 'PUT', re: /^\/api\/v1\/apps\/([^/]+)\/socket$/, did: 'add an app on a socket', what: v => route_param(v.found[1])},
    {method: 'PUT', re: /^\/api\/v1\/apps\/([^/]+)\/folder$/, did: 'put the app on a machine', what: app_put_said},
    {method: 'PUT', re: /^\/api\/v1\/apps\/([^/]+)\/env$/, did: 'set the variables of the app', what: v => route_param(v.found[1])},
    {method: 'DELETE', re: /^\/api\/v1\/apps\/([^/]+)$/, did: 'remove the app', what: v => route_param(v.found[1])},
    {method: 'POST', re: /^\/api\/v1\/services\/([^/]+)\/start$/, did: 'start the app', what: v => route_param(v.found[1])},
    {method: 'POST', re: /^\/api\/v1\/services\/([^/]+)\/stop$/, did: 'stop the app', what: v => route_param(v.found[1])},
    {method: 'GET', re: /^\/api\/v1\/apps$/, did: 'list the apps'},
    {method: 'GET', re: /^\/api\/v1\/forwards$/, did: 'read the forwards'},
    {method: 'PUT', re: /^\/api\/v1\/forwards$/, did: 'write the forwards', what: v => forwards_said(v.asked.forwards)},
    {method: 'GET', re: /^\/api\/v1\/(?:shell|streams\/[^/]+)$/, did: 'join the terminal', what: v => word_of(v.asked.term, v.query.get('term'))},
];
const MODULE_ROUTES = {
    disks: [
        {method: 'GET', re: /^$/, did: 'read the disks'},
        {method: 'GET', re: /^\/usage$/, did: 'count what takes the space', what: v => v.query.get('path')},
        {method: 'GET', re: /^\/usage\/progress$/, did: 'see how the count goes', what: v => v.query.get('path')},
    ],
    docker: [
        {method: 'GET', re: /^(?:\/containers)?$/, did: 'read the containers'},
    ],
    file_manager: [
        {method: 'GET', re: /^$/, did: 'list the folder', what: v => word_of(v.query.get('path'), '~')},
        {method: 'GET', re: /^\/file(\/.*)$/, did: 'read the file', what: v => route_param(v.found[1])},
        {method: 'GET', re: /^\/tar$/, did: 'read as a tar', what: files_sent},
        {method: 'GET', re: /^\/watch$/, did: 'watch the folder', what: v => v.query.get('path')},
        {method: 'GET', re: /^\/room$/, did: 'read the room left', what: v => v.query.get('path')},
        {method: 'POST', re: /^\/mkdir$/, did: 'make the folder', what: v => v.asked.path},
        {method: 'POST', re: /^\/rename$/, did: 'rename', what: v => pair_of(v.asked.from, v.asked.to)},
        {method: 'POST', re: /^\/delete$/, did: 'delete', what: v => v.asked.path},
        {method: 'POST', re: /^\/upload$/, did: 'write the file', what: file_sent},
        {method: 'POST', re: /^\/upload\/tar$/, did: 'write the files of a tar', what: v => v.query.get('dir')},
        {method: 'GET', re: /^\/upload\/part$/, did: 'see which parts are in', what: file_sent},
        {method: 'POST', re: /^\/upload\/part$/, did: 'write a part', what: file_sent},
        {method: 'POST', re: /^\/upload\/finish$/, did: 'finish the file', what: file_sent},
        {method: 'POST', re: /^\/upload\/cancel$/, did: 'give up the file', what: file_sent},
    ],
    packages: [
        {method: 'GET', re: /^$/, did: 'read the packages'},
    ],
    processes: [
        {method: 'GET', re: /^$/, did: 'read the processes'},
    ],
    terminal: [
        {method: 'GET', re: /^$/, did: 'list the terminals'},
        {method: 'POST', re: /^$/, did: 'make a terminal', what: v => v.asked.name},
        {method: 'POST', re: /^\/([^/]+)\/signal$/, did: 'send a signal to the terminal', what: v => signal_of(route_param(v.found[1]), v.asked.signal)},
        {method: 'POST', re: /^\/([^/]+)\/end$/, did: 'end the terminal', what: v => route_param(v.found[1])},
        {method: 'POST', re: /^\/([^/]+)\/join$/, did: 'ask to join the terminal', what: v => route_param(v.found[1])},
    ],
    vulnerabilities: [
        {method: 'GET', re: /^$/, did: 'read the CVEs that hit it'},
    ],
};

// A use of a token in words, {did, what}: did null for a request none of these names, one the
// token had no right to; what '' for one done to no thing of its own
//
//     token_use_said({method: 'POST', path: '/api/v1/remotes/vps1/fs/mkdir', asked: {path: '~/notes'}})
//     {did: 'make the folder', what: '~/notes'}
function token_use_said(use)
{
    // A line entered has the address of the terminal it was entered in (token_line_add)
    if ((use.typed !== undefined) && (use.typed !== null)) {
        return {did: 'type in the terminal', what: token_line_said(use.typed)};
    }
    const method = (use.method === 'HEAD') ? 'GET' : use.method;
    const [pathname, search] = path_split(use.path);
    const mounted = module_mount_of(pathname);
    const routes = (mounted === null) ? ROUTES : MODULE_ROUTES[mounted.mount.manifest.module];
    const tail = (mounted === null) ? pathname : mounted.tail.replace(/\/$/, '');
    for (const route of ((routes === undefined) ? [] : routes)) {
        const found = route.re.exec(tail);
        if ((found === null) || (route.method !== method)) {
            continue;
        }
        const query = new URLSearchParams(search);
        const did = ((route.did === 'list the folder') && (query.get('tree') === '1')) ? 'list the whole tree' : route.did;
        const asked = ((use.asked === undefined) || (use.asked === null)) ? {} : use.asked;
        const what = (route.what === undefined) ? null : route.what({found, query, asked});
        return {did, what: word_of(what, '')};
    }
    return {did: null, what: ''};
}

function path_split(path)
{
    const mark = path.indexOf('?');
    return (mark === -1) ? [path, ''] : [path.slice(0, mark), path.slice(mark + 1)];
}

// The first that is a word at all, else ''
function word_of(...words)
{
    const found = words.find(v => (typeof v === 'string') && (v !== ''));
    return (found === undefined) ? '' : found;
}

function pair_of(from, to)
{
    return ((typeof from === 'string') && (typeof to === 'string')) ? `${from} → ${to}` : '';
}

function signal_of(term, signal)
{
    return (typeof signal === 'string') ? `${term}, ${signal}` : term;
}

// An app sent to run on a machine: its name, and the machine where that is said
function app_put_said(v)
{
    const [name, remote] = [route_param(v.found[1]), word_of(v.query.get('remote'))];
    return (remote === '') ? name : `${name} on ${remote}`;
}

// The forwards a token keeps, by their labels: all of them are written each time
function forwards_said(forwards)
{
    if (Array.isArray(forwards) === false) {
        return '';
    }
    const labels = forwards.filter(v => (v !== null) && (typeof v === 'object')).map(v => word_of(v.label));
    return (forwards.length === 0) ? 'none' : labels.filter(v => (v !== '')).join(', ');
}

// What a tar holds: the folder whole, or the files of it named
function files_sent(v)
{
    const [dir, names] = [word_of(v.query.get('dir')), v.query.getAll('names')];
    return (names.length === 0) ? dir : `${dir}: ${names.join(', ')}`;
}

// The file an upload writes: its name in its folder
function file_sent(v)
{
    const [dir, name] = [word_of(v.query.get('dir')), word_of(v.query.get('name'))];
    return ((dir === '') || (name === '')) ? `${dir}${name}` : `${dir.replace(/\/$/, '')}/${name}`;
}

module.exports = token_use_said;
