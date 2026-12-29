const disk_look = require('./disk_look');
const docker_container_name = require('./docker_container_name');
const docker_folder_argv = require('./docker_folder_argv');
const docker_read = require('./docker_read');
const path = require('path');
const remote_disk = require('./remote_disk');
const service_compose_folder = require('./service_compose_folder');

// Paths every machine has one of its own of: a container that is given one sees that machine's
const RE_OF_EACH_MACHINE = /^\/(dev|proc|sys|run|var\/run|usr|lib|lib64|bin|sbin|boot|etc\/(localtime|timezone|hosts|hostname|resolv\.conf|passwd|group|ssl|ca-certificates))(\/|$)/;
// How docker names a volume nobody named
const RE_NAMELESS = /^[0-9a-f]{64}$/;

// What a service has on its machine that goes with it to another (service_move): its folders and
// its docker volumes, each with how it is copied, and what of it does not go, in words. Asked of
// the machine as it is now, whether the service runs or not.
//
//     {things: [{kind, way, path or volume, …}], stays: ['…'], ports: [8090], images: ['demo/web'],
//      project: 'shop'}
//
//     ports    the ports of the machine it takes for itself, which have to be free there as well
//     images   what it runs that has to be fetched there; one built from its folder is built there
//     project  what compose calls it, for one kept as a folder; none otherwise
//     kind     folder    its own: a program's, or the one its compose file is in; `without`, the
//                        folders of it that go as a mount
//              kept      data/<its name> in the agent's folder: the paths it keeps, and the folder
//                        kept for it
//              mount     a folder of its own folder that its containers write
//              volume    a docker volume, its name as `volume`, with its labels
//              outside   a path of the machine it was given; `fixed` when its compose file names
//                        it, so that it has to be the same path everywhere
//     way      files     as the agent's own user, each file with its mode (transfer_queue, exact)
//              box       as root by docker, each file with its owner too (agent_box_argv)
//     file     true for one file, where a thing is a folder otherwise
async function service_move_things(app, service, remote)
{
    if (service_compose_folder(service) !== null) {
        return await compose_things(app, service, remote);
    }
    const disk = remote_disk(app, remote);
    const out = {things: [], stays: [], ports: [], images: []};
    if ((service.type === 'docker') || (service.image !== null)) {
        out.images.push(service.image);
    }
    else if (service.port !== null) {
        out.ports.push(service.port);
    }

    // Files written as the agent's own user are that user's there too; as any other, docker's to copy
    const way = ((service.type === 'docker') || ((service.image !== null) && (service.user !== null))) ? 'box' : 'files';
    if (service.type === 'shell') {
        await program_folder_add(out, disk, remote, service, way);
    }
    const kept = path.posix.join(remote.state.resources.dir, 'data', service.name);
    if (is_keeping(service) && (await disk_look(disk, kept) !== null)) {
        out.things.push({kind: 'kept', way, path: kept});
    }
    for (const source of outside_of(service)) {
        await outside_add(out, disk, {source, way, fixed: false});
    }
    for (const name of volumes_named(service)) {
        await volume_add(app, remote, out, name);
    }
    if ((service.type === 'docker') || (service.image !== null)) {
        await containers_say(app, remote, out, service.state.instances.map(v => docker_container_name(service, v.slot)));
    }
    return out;
}

// A program's folder, as its agent finds it: a path from /, or one in the agent's services folder.
// One that named none runs in that folder itself, with every other that named none, and one may
// name the whole home of its user: neither is its own, and neither goes.
async function program_folder_add(out, disk, remote, service, way)
{
    const services = services_dir_of(remote);
    if (service.cwd === null) {
        out.stays.push(`it names no folder of its own: what it wrote in ${services}, where all such programs run, stays`);
        return;
    }
    const folder = path.posix.resolve(services, service.cwd);
    const home = (await disk.list('~')).path;
    if ([home, services, remote.state.resources.dir].some(v => (v === folder) || v.startsWith(`${folder.replace(/\/$/, '')}/`))) {
        out.stays.push(`it runs in ${folder}, which holds more than itself: nothing of that folder goes, and it runs in ${(folder === home) ? 'the home' : 'the same folder'} there`);
        return;
    }
    if (await disk_look(disk, folder) !== null) {
        out.things.push({kind: 'folder', way, path: folder, without: []});
    }
}

// A docker service kept as a folder: its compose file says what its containers are given. What is
// mounted from its folder is theirs, whatever user they run as; the rest of the folder is the
// agent's own user's, as serviceman or a person wrote it.
async function compose_things(app, service, remote)
{
    const disk = remote_disk(app, remote);
    const out = {things: [], stays: [], ports: []};
    const root = service.cwd.replace(/(.)\/+$/, '$1');
    const config = JSON.parse(await docker_read(app, remote, docker_folder_argv(service, ['config', '--format', 'json'])));
    out.project = config.name;
    out.ports.push(...Object.values(config.services || {}).flatMap(v => v.ports || []).map(v => parseInt(v.published, 10)).filter(v => Number.isInteger(v)));
    out.images = Object.values(config.services || {}).filter(v => (v.build === undefined) && (typeof v.image === 'string')).map(v => v.image);
    const mounts = Object.values(config.services || {}).flatMap(v => v.volumes || []);
    const binds = Array.from(new Set(mounts.filter(v => v.type === 'bind').map(v => path.posix.normalize(v.source).replace(/(.)\/+$/, '$1'))));
    const inside = [];
    for (const source of outermost(binds.filter(v => is_under(v, root)))) {
        const found = await disk_look(disk, source);
        if ((found !== null) && (found.kind === 'dir')) {
            inside.push(source);
        }
    }
    if (inside.includes(root)) {
        out.things.push({kind: 'folder', way: 'box', path: root, without: []});
    }
    else {
        out.things.push({kind: 'folder', way: 'files', path: root, without: inside.map(v => path.posix.relative(root, v))});
        out.things.push(...inside.map(v => ({kind: 'mount', way: 'box', path: v})));
    }
    for (const source of outermost(binds.filter(v => (is_under(v, root) === false)))) {
        await outside_add(out, disk, {source, way: 'box', fixed: true});
    }
    const named = config.volumes || {};
    for (const key of Array.from(new Set(mounts.filter(v => (v.type === 'volume') && (typeof v.source === 'string')).map(v => v.source)))) {
        await volume_add(app, remote, out, ((named[key] === undefined) || (named[key] === null) || (named[key].name === undefined)) ? key : named[key].name);
    }
    const ids = (await docker_read(app, remote, docker_folder_argv(service, ['ps', '--all', '--quiet']))).split('\n').filter(v => v !== '');
    await containers_say(app, remote, out, ids);
    return out;
}

// A path of the machine the service was given. What every machine has of its own stays there, and so
// does a socket or a device: only a file and a folder can be copied.
async function outside_add(out, disk, {source, way, fixed})
{
    if (RE_OF_EACH_MACHINE.test(source)) {
        return;
    }
    const found = await disk_look(disk, source);
    if (found === null) {
        return;
    }
    out.things.push(Object.assign({kind: 'outside', way: (found.kind === 'file') ? 'files' : way, path: source, fixed}, (found.kind === 'file') ? {file: true} : {}));
}

// A docker volume by its name, when it is there: one of docker's own, which it keeps on that
// machine's disk. One made with options is somewhere else, a share or a folder of its own, and is
// made the same on the other machine with nothing copied.
async function volume_add(app, remote, out, name)
{
    let found;
    try {
        found = JSON.parse(await docker_read(app, remote, ['volume', 'inspect', '--format', '{{json .}}', name]));
    }
    catch (error) {
        if (/no such volume/i.test(error.message)) {
            return;
        }
        throw error;
    }
    if ((found.Driver !== 'local') || (Object.keys(found.Options || {}).length > 0)) {
        out.stays.push(`the docker volume ${name} is made with options of its own, not kept by docker on ${remote.name}: nothing of it is copied`);
        return;
    }
    out.things.push({kind: 'volume', way: 'box', volume: name, labels: found.Labels || {}});
}

// What only its containers know: a volume its image asked for and nobody named goes with the
// container when that is made again, on this machine as on any other, and does not go along
async function containers_say(app, remote, out, names)
{
    for (const name of names) {
        let mounts;
        try {
            mounts = JSON.parse(await docker_read(app, remote, ['inspect', '--format', '{{json .Mounts}}', name]));
        }
        catch (error) {
            // Never made here, or taken away: it holds nothing
            if (/no such (object|container)/i.test(error.message)) {
                continue;
            }
            throw error;
        }
        for (const mount of (mounts || []).filter(v => (v.Type === 'volume') && RE_NAMELESS.test(v.Name))) {
            out.stays.push(`what it writes to ${mount.Destination} is in a docker volume with no name, which goes with its container: it does not go along`);
        }
    }
}

function is_keeping(service)
{
    return volumes_of(service).some(v => v.kind === 'kept') || (service.folders || []).some(v => v.path === null);
}

// A program that names no image runs in no container, and its volumes do nothing
function volumes_of(service)
{
    return ((service.volumes === undefined) || (service.image === null)) ? [] : service.volumes;
}

function volumes_named(service)
{
    return Array.from(new Set(volumes_of(service).filter(v => v.kind === 'volume').map(v => v.source)));
}

function outside_of(service)
{
    const sources = volumes_of(service).filter(v => v.kind === 'path').map(v => v.source).concat((service.folders || []).map(v => v.path).filter(v => v !== null));
    return outermost(Array.from(new Set(sources)));
}

// The paths of a list that lie under no other of it: what holds a folder holds all in it
function outermost(paths)
{
    return paths.filter(v => (paths.some(vv => (vv !== v) && is_under(v, vv)) === false));
}

function is_under(full, dir)
{
    return (full === dir) || full.startsWith(`${dir.replace(/\/$/, '')}/`);
}

// The folder of what an agent installs; one from before it said so keeps it beside itself
function services_dir_of(remote)
{
    const resources = remote.state.resources;
    return ((typeof resources.services === 'string') ? resources.services : path.posix.join(resources.dir, 'services')).replace(/(.)\/+$/, '$1');
}

service_move_things.services_dir_of = services_dir_of;

module.exports = service_move_things;
