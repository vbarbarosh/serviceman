const is_secret_name = require('./is_secret_name');
const module_mount_of = require('./module_mount_of');
const module_route = require('./module_route');
const object_from_line = require('../../../helpers/object_from_line');

// The fields kept of a body sent to one of serviceman's own routes; a module's manifest names
// the fields of each of its commands
const FIELDS = [
    {method: 'PUT', re: /^\/api\/v1\/forwards$/, fields: ['forwards']},
    {method: 'PUT', re: /^\/api\/v1\/apps\/[^/]+\/socket$/, fields: ['socket', 'remote']},
    {method: 'PATCH', re: /^\/api\/v1\/apps\/[^/]+$/, fields: ['name', 'title']},
];
const TEXT_MAX = 1000;
const VALUE_MAX = 8000;

// What a token asked for in the body of its request, for its history: the fields its route is
// known to take and no other, null for none. A field that may hold a secret is there as ***, one
// inside a list too, and an env by its names, the values left out: a password is given to a
// terminal that way.
//
//     token_use_asked('POST', '/api/v1/remotes/vps1/terminals', '{"name": "work", "env": {"KEY": "…"}}')
//     {name: 'work', env: ['KEY']}
function token_use_asked(method, pathname, text)
{
    // Most requests have no body: nothing is parsed, and thrown, for them
    const body = (text === '') ? null : object_from_line(text);
    if (body === null) {
        return null;
    }
    const fields = fields_of(method, pathname).filter(v => ((body[v] !== undefined) && (body[v] !== null)));
    return (fields.length === 0) ? null : Object.fromEntries(fields.map(v => [v, value_kept(v, body[v])]));
}

function fields_of(method, pathname)
{
    const own = FIELDS.find(v => (v.method === method) && v.re.test(pathname));
    if (own !== undefined) {
        return own.fields;
    }
    const mounted = module_mount_of(pathname);
    const route = (mounted === null) ? null : module_route(mounted.mount.manifest, method, mounted.tail);
    if ((route === null) || (route.kind === null)) {
        return [];
    }
    const command = mounted.mount.manifest.kinds.find(v => v.kind === route.kind).commands.find(v => v.command === route.command);
    return ((command === undefined) || (command.body === undefined)) ? [] : command.body;
}

function value_kept(field, value)
{
    if (field === 'env') {
        return ((typeof value === 'object') && (Array.isArray(value) === false)) ? Object.keys(value) : '***';
    }
    if (is_secret_name(field)) {
        return '***';
    }
    if (typeof value === 'string') {
        return (value.length > TEXT_MAX) ? `${value.slice(0, TEXT_MAX)}…` : value;
    }
    const json = JSON.stringify(value, (name, v) => (is_secret_name(name) ? '***' : v));
    return (json.length > VALUE_MAX) ? `${json.length} characters of JSON, too long to keep` : JSON.parse(json);
}

module.exports = token_use_asked;
