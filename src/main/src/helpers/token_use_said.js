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
    {method: 'GET', re: /^\/api\/v1\/status$/, did: 'read status'},
    {method: 'GET', re: /^\/api\/v1\/remotes\/[^/]+\/metrics$/, did: 'read charts'},
    {method: 'GET', re: /^\/api\/v1\/remotes\/[^/]+\/uptime$/, did: 'read uptime'},
    {method: 'GET', re: /^\/api\/v1\/remotes\/[^/]+\/ports$/, did: 'read ports'},
    {method: 'PUT', re: /^\/api\/v1\/services\/([^/]+)\/zip$/, did: 'upload version', what: v => route_param(v.found[1])},
    {method: 'PUT', re: /^\/api\/v1\/apps\/([^/]+)$/, did: 'upload app', what: v => route_param(v.found[1])},
    {method: 'PUT', re: /^\/api\/v1\/apps\/([^/]+)\/socket$/, did: 'add socket app', what: v => route_param(v.found[1])},
    {method: 'PUT', re: /^\/api\/v1\/apps\/([^/]+)\/folder$/, did: 'deploy app', what: app_put_said},
    {method: 'PUT', re: /^\/api\/v1\/apps\/([^/]+)\/env$/, did: 'set env', what: app_env_said},
    {method: 'PATCH', re: /^\/api\/v1\/apps\/([^/]+)$/, did: 'rename app', what: app_rename_said},
    {method: 'DELETE', re: /^\/api\/v1\/apps\/([^/]+)$/, did: 'remove app', what: v => route_param(v.found[1])},
    {method: 'POST', re: /^\/api\/v1\/services\/([^/]+)\/start$/, did: 'start app', what: v => route_param(v.found[1])},
    {method: 'POST', re: /^\/api\/v1\/services\/([^/]+)\/stop$/, did: 'stop app', what: v => route_param(v.found[1])},
    {method: 'GET', re: /^\/api\/v1\/apps$/, did: 'list apps'},
    {method: 'GET', re: /^\/api\/v1\/forwards$/, did: 'read forwards'},
    {method: 'PUT', re: /^\/api\/v1\/forwards$/, did: 'write forwards', what: v => forwards_said(v.asked.forwards)},
    {method: 'GET', re: /^\/api\/v1\/(?:shell|streams\/[^/]+)$/, did: 'join terminal', what: v => word_of(v.asked.term, v.query.get('term'))},
];
const MODULE_ROUTES = {
    disks: [
        {method: 'GET', re: /^$/, did: 'read disks'},
        {method: 'GET', re: /^\/usage$/, did: 'disk usage', what: v => v.query.get('path')},
        {method: 'GET', re: /^\/usage\/progress$/, did: 'disk usage progress', what: v => v.query.get('path')},
    ],
    docker: [
        {method: 'GET', re: /^(?:\/containers)?$/, did: 'read containers'},
    ],
    file_manager: [
        {method: 'GET', re: /^$/, did: 'list folder', what: v => word_of(v.query.get('path'), '~')},
        {method: 'GET', re: /^\/file(\/.*)$/, did: 'read file', what: v => route_param(v.found[1])},
        {method: 'GET', re: /^\/tar$/, did: 'download tar', what: files_sent},
        {method: 'GET', re: /^\/watch$/, did: 'watch folder', what: v => v.query.get('path')},
        {method: 'GET', re: /^\/room$/, did: 'free space', what: v => v.query.get('path')},
        {method: 'POST', re: /^\/mkdir$/, did: 'create folder', what: v => v.asked.path},
        {method: 'POST', re: /^\/rename$/, did: 'rename', what: v => pair_of(v.asked.from, v.asked.to)},
        {method: 'POST', re: /^\/delete$/, did: 'delete', what: v => v.asked.path},
        {method: 'POST', re: /^\/upload$/, did: 'write file', what: file_sent},
        {method: 'POST', re: /^\/upload\/tar$/, did: 'extract tar', what: v => v.query.get('dir')},
        {method: 'GET', re: /^\/upload\/part$/, did: 'list parts', what: file_sent},
        {method: 'POST', re: /^\/upload\/part$/, did: 'write part', what: file_sent},
        {method: 'POST', re: /^\/upload\/finish$/, did: 'finish upload', what: file_sent},
        {method: 'POST', re: /^\/upload\/cancel$/, did: 'cancel upload', what: file_sent},
    ],
    packages: [
        {method: 'GET', re: /^$/, did: 'read packages'},
    ],
    processes: [
        {method: 'GET', re: /^$/, did: 'read processes'},
    ],
    terminal: [
        {method: 'GET', re: /^$/, did: 'list terminals'},
        {method: 'POST', re: /^$/, did: 'create terminal', what: v => v.asked.name},
        {method: 'POST', re: /^\/([^/]+)\/signal$/, did: 'signal terminal', what: v => signal_of(route_param(v.found[1]), v.asked.signal)},
        {method: 'POST', re: /^\/([^/]+)\/end$/, did: 'end terminal', what: v => route_param(v.found[1])},
        {method: 'POST', re: /^\/([^/]+)\/join$/, did: 'request terminal', what: v => route_param(v.found[1])},
    ],
    vulnerabilities: [
        {method: 'GET', re: /^$/, did: 'read CVEs'},
    ],
};

// A use of a token in words, {did, what}: did null for a request none of these names, one the
// token had no right to; what '' for one done to no thing of its own
//
//     token_use_said({method: 'POST', path: '/api/v1/remotes/vps1/fs/mkdir', asked: {path: '~/notes'}})
//     {did: 'create folder', what: '~/notes'}
function token_use_said(use)
{
    // A line entered has the address of the terminal it was entered in (token_line_add)
    if ((use.typed !== undefined) && (use.typed !== null)) {
        return {did: 'type in terminal', what: token_line_said(use.typed)};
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
        const did = ((route.did === 'list folder') && (query.get('tree') === '1')) ? 'list tree' : route.did;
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

// An app sent to run on a remote: its name, and the remote where that is said
function app_put_said(v)
{
    const [name, remote, from] = [route_param(v.found[1]), word_of(v.query.get('remote')), word_of(v.query.get('env_of'))];
    return `${(remote === '') ? name : `${name} on ${remote}`}${(from === '') ? '' : `, env of ${from}`}`;
}

// An app given variables: its name, and the app that those it lacked were copied from
function app_env_said(v)
{
    const [name, from] = [route_param(v.found[1]), word_of(v.query.get('of'))];
    return (from === '') ? name : `${name}, env of ${from}`;
}

// An app renamed: its name, and the one it was to have; its new title, where that is all it was given
function app_rename_said(v)
{
    const name = route_param(v.found[1]);
    return pair_of(name, v.asked.name) || ((typeof v.asked.title === 'string') ? `${name}, title ${v.asked.title}` : name);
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
