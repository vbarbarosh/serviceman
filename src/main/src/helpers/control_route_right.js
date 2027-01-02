const module_mount_of = require('./module_mount_of');
const module_route = require('./module_route');
const route_param = require('./route_param');

// What a token other than the owner's may ask of the control door: these rights and nothing
// else, each of one remote but the status. Every other route is the owner's alone, a route
// added later included, until it is written here on purpose. The modules' rights are not
// here: each module's manifest names its own, door by door (module_mount_of).
//
//     right    its name, as a token holds it
//     said     what a refusal says the token may not do
//     under    the right that holds it too, when one does, or a list of them: a read alone, such
//              as forwards_read, is under the right that reads and writes the same, so a token
//              given the wider one, a token made before the read alone was among them, reads as it
//              did
//     methods  the methods it allows
//     re       the route, the remote's name its first group; a route of a service or of the
//              forwards names no remote here, and the route itself keeps the token to the
//              remotes it sees
const RIGHTS = [
    {right: 'status', said: 'read the status', methods: ['GET', 'HEAD'], re: /^\/api\/v1\/status$/},
    {right: 'metrics', said: 'read the charts', methods: ['GET', 'HEAD'], re: /^\/api\/v1\/remotes\/([^/]+)\/metrics$/},
    {right: 'metrics', said: 'read the uptime', methods: ['GET', 'HEAD'], re: /^\/api\/v1\/remotes\/([^/]+)\/uptime$/},
    {right: 'ports', said: 'read the ports', methods: ['GET', 'HEAD'], re: /^\/api\/v1\/remotes\/([^/]+)\/ports$/},
    {right: 'versions', said: 'send a new version of an app', methods: ['PUT'], re: /^\/api\/v1\/services\/[^/]+\/zip$/},
    {right: 'apps', said: 'send an app of files', methods: ['PUT'], re: /^\/api\/v1\/apps\/[^/]+$/},
    {right: 'apps', said: 'add an app on a socket', methods: ['PUT'], re: /^\/api\/v1\/apps\/[^/]+\/socket$/},
    {right: 'apps_read', said: 'list the apps', under: ['apps', 'app_folders'], methods: ['GET'], re: /^\/api\/v1\/apps$/},
    {right: 'app_folders', said: 'make an app that runs on a remote', methods: ['PUT'], re: /^\/api\/v1\/apps\/[^/]+\/folder$/},
    {right: 'app_folders', said: 'set the variables of an app', methods: ['PUT'], re: /^\/api\/v1\/apps\/[^/]+\/env$/},
    {right: 'app_folders', said: 'rename an app', methods: ['PATCH'], re: /^\/api\/v1\/apps\/[^/]+$/},
    {right: 'app_folders', said: 'remove an app', methods: ['DELETE'], re: /^\/api\/v1\/apps\/[^/]+$/},
    {right: 'app_folders', said: 'start or stop an app', methods: ['POST'], re: /^\/api\/v1\/services\/[^/]+\/(?:start|stop)$/},
    {right: 'forwards_read', said: 'read the forwards', under: 'forwards', methods: ['GET'], re: /^\/api\/v1\/forwards$/},
    {right: 'forwards', said: 'write the forwards', methods: ['PUT'], re: /^\/api\/v1\/forwards$/},
];

// The right a request needs, {right, said, under, remote}: under null for a right no other
// holds, a list where several do, remote null for one of no remote; null when it needs one no
// token but the owner's has. Of a module's door, `fenced` is the right that is let in there too, to
// what is in the token's own fence (token_fence).
function control_route_right(method, pathname)
{
    for (const item of RIGHTS) {
        const found = item.re.exec(pathname);
        if ((found !== null) && item.methods.includes(method)) {
            return {right: item.right, said: item.said, under: (item.under === undefined) ? null : item.under, remote: (found[1] === undefined) ? null : route_param(found[1])};
        }
    }
    const mounted = module_mount_of(pathname);
    if (mounted === null) {
        return null;
    }
    // A right to the whole module is to every request under it; the module says what is a door
    const manifest = mounted.mount.manifest;
    const given = (manifest.right === undefined) ? module_route(manifest, method, mounted.tail) : {right: manifest.right};
    if ((given === null) || (given.right === null)) {
        return null;
    }
    const {right, said, under, fenced} = given.right;
    return Object.assign({right, said, under: (under === undefined) ? null : under, remote: mounted.remote}, (fenced === undefined) ? {} : {fenced});
}

control_route_right.RIGHTS = Array.from(new Set(RIGHTS.map(v => v.right).concat(module_mount_of.MODULE_MOUNTS.flatMap(v => manifest_rights(v.manifest)))));

// Every right a manifest names, in its order
function manifest_rights(manifest)
{
    const kinds = manifest.kinds.flatMap(v => [(v.read === undefined) ? undefined : v.read.right].concat(v.commands.map(vv => vv.right)));
    const doors = manifest.doors.map(v => v.right);
    return [manifest.right].concat(kinds, doors).filter(v => v !== undefined).flatMap(v => [v.right].concat(v.fenced || []));
}

module.exports = control_route_right;
