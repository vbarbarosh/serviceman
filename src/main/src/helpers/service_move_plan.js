const compose_project_elsewhere = require('./compose_project_elsewhere');
const config_from_file = require('./config_from_file');
const control_tokens_read = require('./control_tokens_read');
const database_engines = require('./database_engines');
const databases_read = require('./databases_read');
const disk_look = require('./disk_look');
const docker_folder_argv = require('./docker_folder_argv');
const docker_read = require('./docker_read');
const fs = require('fs');
const path = require('path');
const remote_call = require('./remote_call');
const remote_can = require('./remote_can');
const remote_devices_refusal = require('./remote_devices_refusal');
const remote_disk = require('./remote_disk');
const service_compose_folder = require('./service_compose_folder');
const service_move_can = require('./service_move_can');
const service_move_entry = require('./service_move_entry');
const service_move_taken = require('./service_move_taken');
const service_move_things = require('./service_move_things');
const service_moves = require('./service_moves');
const services_using = require('./services_using');

// du of a big folder on a slow disk is minutes
const SIZE_TIMEOUT_MS = 600000;
// How many ports after its engine's own are tried for a database brought to a machine that has that
// one taken
const PORTS_TRIED = 50;
// How many paths of its lines are looked for on the other machine
const WORDS_LOOKED = 20;
// A file system whose files are on another machine
const RE_AWAY_TYPE = /^(nfs4?|cifs|smb3|9p|ceph|afs|fuse\..+)$/;
// A path in a line of the config: what starts one, and what it runs up to
const RE_PATHS = /(?:^|[\s"'=:,;(])(\/[^\s"':,;()]+)/g;

// What moving a service to another machine would do, asked of both as they are now, with nothing
// changed on either: what goes, from where to where and how much it is, what of it stays, what is
// worth knowing before, and what stands in the way. The page shows it, and the move itself is made
// from one worked out anew (service_move).
//
//     asked = {to, folder, use}
//     to      the machine's name
//     folder  its folder there, from /, or left out for the same place in that machine's own folders
//     use     what is on that machine already and is to be used as it is, its paths there: its folder,
//             or a path it was given. Never by itself: it may be older than what stays behind
//
//     {service, from, to, folder: {from, to, there}, things, stays, warns, stops, bytes, paths,
//      forwards, images, project}
//     things  service_move_things', each with `to`, its path there, `bytes`, null when nobody can
//             say, `bring`, whether it is copied, and `there`: null for nothing, 'left' for what this
//             service left there itself when it moved away, 'other' for anything else
//     stops   why it cannot go now, in words, the first the one to mend first; [] when it can
async function service_move_plan(app, service, asked)
{
    const out = {service: service.name, from: service.remotes[0], to: String(asked.to), folder: null, things: [], stays: [], warns: [], stops: [], bytes: null, paths: [], forwards: [], images: []};
    const from = app.remote_by_name[out.from];
    const to = app.remote_by_name[out.to];
    const refused = service_move_can(service) || machines_refuse(from, to, out);
    if (refused !== '') {
        out.stops.push(refused);
        return out;
    }
    const has_docker = (service.type === 'docker') || (service.image !== null);
    if (has_docker && (await docker_refuse(app, to, service, out) === true)) {
        return out;
    }
    const no_devices = await remote_devices_refusal(app, to, service.devices);
    if (no_devices !== '') {
        out.stops.push(no_devices);
        return out;
    }
    Object.assign(out, await service_move_things(app, service, from));
    const homes = await homes_of(app, from, to);
    if (is_shared_folder(service, homes)) {
        out.stops.push(`Compose file in a shared folder: ${service.cwd}`);
        return out;
    }
    folder_put(out, service, asked, homes);
    for (const thing of out.things) {
        await thing_put(app, from, to, out, thing, asked, homes);
        await mounts_check(app, from, out, thing);
    }
    await project_check(app, to, out);
    databases_put(app, service, out, has_docker, await ports_taken(app, from, to, out));
    await room_check(app, to, out);
    warns_put(app, service, from, to, out);
    await words_check(app, service, from, to, out);
    config_check(app, service, out);
    return out;
}

// '' when both machines can do their part, or the reason one cannot
function machines_refuse(from, to, out)
{
    if (to === undefined) {
        return `No machine named ${out.to}`;
    }
    if (from === to) {
        return `Already on ${out.to}`;
    }
    if (from.state.phase !== 'online') {
        return `${out.from} is offline`;
    }
    if (to.state.phase !== 'online') {
        return `${out.to} is offline`;
    }
    for (const remote of [from, to]) {
        if ((remote_can(remote, 'copy_exact') === false) || (remote_can(remote, 'box') === false)) {
            return `Agent on ${remote.name} is outdated`;
        }
    }
    return '';
}

// Whether that machine cannot run a container, the reasons in stops
async function docker_refuse(app, to, service, out)
{
    try {
        await docker_read(app, to, ['version', '--format', '{{.Server.Version}}']);
        if (service_compose_folder(service) !== null) {
            await docker_read(app, to, ['compose', 'version', '--short']);
        }
    }
    catch (error) {
        const compose = /compose/.test(error.message) || /unknown (flag|command)|is not a docker command/.test(error.message);
        out.stops.push(compose ? `No Docker Compose on ${out.to}: apt-get install docker-compose-v2` : `No Docker on ${out.to}: ${error.message}`);
        return true;
    }
    return false;
}

// The folders of each machine that stand for the same: where its agent installs, where it lives,
// and its user's home, the narrowest first
async function homes_of(app, from, to)
{
    const homes = await Promise.all([from, to].map(v => remote_disk(app, v).list('~')));
    return [
        [service_move_things.services_dir_of(from), service_move_things.services_dir_of(to)],
        [from.state.resources.dir, to.state.resources.dir],
        [homes[0].path, homes[1].path],
    ].map(v => v.map(vv => vv.replace(/(.)\/+$/, '$1')));
}

// Whether its compose file stands in the home of the agent's user, or above it or the agent's own
// folders: all else there would go with it, and be deleted with it later. A program in such a folder
// goes without it (service_move_things).
function is_shared_folder(service, homes)
{
    const folder = (service.type === 'docker') ? service_compose_folder(service) : null;
    return (folder !== null) && homes.some(v => (v[0] === folder.replace(/(.)\/+$/, '$1')) || v[0].startsWith(`${folder.replace(/\/+$/, '')}/`));
}

function path_there(full, pairs)
{
    const found = pairs.filter(v => (full === v[0]) || full.startsWith(`${v[0].replace(/\/$/, '')}/`)).sort((a, b) => b[0].length - a[0].length)[0];
    return (found === undefined) ? full : path.posix.join(found[1], path.posix.relative(found[0], full));
}

// Its folder there: the one asked for, or the same place in that machine's folders. compose names
// what it makes after the folder, its volumes above all, so a compose folder keeps its last name.
function folder_put(out, service, asked, homes)
{
    const named = (service.type === 'docker') || ((typeof service.cwd === 'string') && path.posix.isAbsolute(service.cwd));
    if ((service.cwd === null) || (service.cwd === undefined)) {
        return;
    }
    const before = named ? service.cwd.replace(/(.)\/+$/, '$1') : path.posix.join(homes[0][0], service.cwd);
    const own = path_there(before, homes);
    const wanted = (named && (typeof asked.folder === 'string') && (asked.folder.trim() !== '')) ? asked.folder.trim().replace(/(.)\/+$/, '$1') : own;
    out.folder = {from: before, to: wanted, own, named, use: (named && is_used(asked, wanted)), there: null};
    if (path.posix.isAbsolute(wanted) === false) {
        out.stops.push(`Not an absolute path: ${wanted}`);
        return;
    }
    if ((service.type === 'docker') && (path.posix.basename(wanted) !== path.posix.basename(before))) {
        out.stops.push(`Compose folder must be named ${path.posix.basename(before)}`);
    }
    if (named && (before !== wanted)) {
        out.paths.push([before, wanted]);
    }
}

function is_used(asked, full)
{
    return Array.isArray(asked.use) && asked.use.includes(full);
}

// One thing at its place there: its path, how much it is, and what stands there now
async function thing_put(app, from, to, out, thing, asked, homes)
{
    const left = service_moves.left_of(app, out.service, out.to);
    if (thing.kind === 'volume') {
        thing.to = thing.volume;
        thing.there = (await service_move_taken(app, to, thing) === false) ? null : (left.some(v => v.volume === thing.volume) ? 'left' : 'other');
        thing.bring = true;
        thing.bytes = await remote_disk(app, from).box_size(thing.volume);
        if (thing.there === 'other') {
            out.stops.push(`Volume ${thing.volume} already exists on ${out.to}`);
        }
        return;
    }
    const inside = (thing.kind === 'folder') || (thing.kind === 'mount');
    thing.to = inside ? path_there(thing.path, [[out.folder.from, out.folder.to]]) : ((thing.kind === 'outside') && thing.fixed) ? thing.path : path_there(thing.path, homes);
    thing.there = (await service_move_taken(app, to, thing) === false) ? null : (left.some(v => v.path === thing.to) ? 'left' : 'other');
    thing.bring = (inside ? (out.folder.use === false) : (((thing.kind === 'outside') && (thing.there === 'other')) === false));
    if (thing.kind === 'folder') {
        out.folder.there = thing.there;
    }
    thing.bytes = await size_of(app, from, thing);
    if ((thing.kind === 'outside') && (thing.path !== thing.to)) {
        out.paths.push([thing.path, thing.to]);
    }
    if ((thing.kind === 'folder') && (thing.there === 'other') && (out.folder.use === false)) {
        out.stops.push(`${thing.to} already exists on ${out.to}`);
    }
    if ((thing.kind === 'outside') && (thing.there === 'other') && (is_used(asked, thing.to) === false)) {
        out.stops.push(`${thing.to} already exists on ${out.to}`);
    }
    if ((thing.kind === 'kept') && (thing.there === 'other')) {
        out.stops.push(`${thing.to} already exists on ${out.to}`);
    }
}

// What is mounted in a folder that goes: a copy goes into it. A disk of the machine holds what is
// the service's own; a folder of another machine is not its to carry about, whatever its size.
async function mounts_check(app, from, out, thing)
{
    if ((thing.path === undefined) || (thing.file === true) || (thing.bring === false)) {
        return;
    }
    for (const mount of await remote_disk(app, from).mounts(thing.path)) {
        if (RE_AWAY_TYPE.test(mount.type) === false) {
            if (mount.path !== thing.path) {
                out.warns.push(`Separate disk at ${mount.path}: copied as files`);
            }
            continue;
        }
        const itself = (thing.kind === 'outside') && (mount.path === thing.path);
        out.stops.push(`Network mount at ${mount.path}: ${itself ? `mount it on ${out.to} too` : 'unmount it first'}`);
    }
}

async function project_check(app, to, out)
{
    if (out.project === undefined) {
        return;
    }
    const other = await compose_project_elsewhere(app, to, out.project, out.folder.to);
    if (other !== '') {
        out.stops.push(`Compose project ${out.project} already exists on ${out.to}: ${other}`);
    }
}

// How much a thing is, null when nobody can say: what goes as root is counted as root, the rest as
// the machine counts its disks, less the folders of it that go apart
async function size_of(app, remote, thing)
{
    const disk = remote_disk(app, remote);
    if (thing.file === true) {
        return (await disk.stat(thing.path)).size;
    }
    if (thing.way === 'box') {
        return await disk.box_size(thing.path);
    }
    let bytes = (await remote_call(app, remote, 'disk_usage', {path: thing.path}, SIZE_TIMEOUT_MS)).total;
    for (const name of (thing.without || [])) {
        bytes -= (await remote_call(app, remote, 'disk_usage', {path: path.posix.join(thing.path, name), kept: true}, SIZE_TIMEOUT_MS)).total;
    }
    return Math.max(0, bytes);
}

// The ports of that machine something listens on, by port: who. Two agents of one computer share its
// ports, and there the one it has now is its own.
async function ports_taken(app, from, to, plan)
{
    const out = new Map();
    const answer = await remote_call(app, to, 'port_list', {}).catch(() => ({items: []}));
    for (const item of answer.items.filter(v => v.proto === 'tcp')) {
        out.set(item.port, (item.users.length === 0) ? '' : item.users[0].name);
    }
    if (from.state.resources.hostname !== to.state.resources.hostname) {
        for (const port of plan.ports.filter(v => out.has(v))) {
            const who = (out.get(port) === '') ? '' : `: ${out.get(port)}`;
            plan.stops.push(`Port ${port} in use on ${plan.to}${who}`);
        }
    }
    return out;
}

// The databases it picked stay with their servers. A program finds one on another machine at a
// forward's port on its own (database_url), so one is made where none is; a container has a
// 127.0.0.1 of its own, where no forward listens.
function databases_put(app, service, out, inside, taken)
{
    const servers = databases_read(app).servers;
    for (const name of new Set((service.databases || []).map(v => v.server))) {
        const server = servers.find(v => v.name === name);
        const databases = service.databases.filter(v => v.server === name).map(v => v.database).join(', ');
        if ((server === undefined) || (server.remote === out.to)) {
            continue;
        }
        if (inside) {
            out.stops.push(`Database ${databases} on ${server.remote}: unreachable from a container on ${out.to}`);
            continue;
        }
        const brought = app.config.forwards.some(v => (v.database === name) && (v.to.here === false) && (v.to.remote === out.to) && (v.to.port !== null) && (v.off === false));
        out.stays.push(`Database ${databases} stays on ${server.remote}: ${brought ? 'existing forward' : 'new forward'}`);
        if (brought) {
            continue;
        }
        const own = database_engines.find(v => v.value === server.engine).port;
        const port = Array.from({length: PORTS_TRIED}, (v, i) => own + i).find(v => (taken.has(v) === false));
        out.forwards.push({label: label_free(`${name} → ${out.to}`, app.config.forwards.map(v => v.label)), database: name, from: {remote: server.remote, port: server.port}, to: {remote: out.to, port}});
    }
}

function label_free(label, labels)
{
    return [label].concat(Array.from({length: labels.length + 1}, (v, i) => `${label} ${i + 2}`)).find(v => (labels.includes(v) === false));
}

// Whether that machine has the room for all that goes, on the disk each part goes to
async function room_check(app, to, out)
{
    const going = out.things.filter(v => v.bring && (v.bytes !== null));
    out.bytes = going.reduce((sum, v) => sum + v.bytes, 0);
    const places = [{where: (out.folder === null) ? '~' : out.folder.to, bytes: going.filter(v => v.kind !== 'volume').reduce((sum, v) => sum + v.bytes, 0)}];
    if (going.some(v => v.kind === 'volume')) {
        const root = await docker_read(app, to, ['info', '--format', '{{.DockerRootDir}}']);
        places.push({where: root, bytes: going.filter(v => v.kind === 'volume').reduce((sum, v) => sum + v.bytes, 0)});
    }
    for (const place of places.filter(v => v.bytes > 0)) {
        const room = await remote_disk(app, to).room(place.where);
        place.free = room.bytes_free;
        if (room.bytes_free < place.bytes) {
            out.stops.push(`Not enough space on ${out.to}: ${size_text(place.bytes)} needed, ${size_text(room.bytes_free)} free`);
        }
    }
}

// What else names what goes, and goes on naming what stays behind
function warns_put(app, service, from, to, out)
{
    const going = out.things.filter(v => v.bring && (v.path !== undefined)).map(v => v.path);
    function holds(full) {
        return going.some(v => (full === v) || String(full).startsWith(`${v}/`));
    }

    const volumes = out.things.filter(v => v.bring && (v.volume !== undefined)).map(v => v.volume);
    for (const other of services_using(app, service, from, {paths: going, volumes})) {
        out.warns.push(`${other.at} also used by ${other.name}: separate copies after the move`);
    }
    for (const mount of app.config.mounts.filter(v => (v.from.remote === out.from) && holds(v.from.path))) {
        out.warns.push(`Mount ${mount.label} keeps showing the old folder on ${out.from}`);
    }
    for (const dir of (from.log_dirs || []).filter(v => holds(v.path))) {
        out.warns.push(`Log folder not set up on ${out.to}: ${dir.path}`);
    }
    for (const token of control_tokens_read(app).filter(v => (v.revoked_at === undefined) && (v.services || []).includes(service.name) && (v.remotes.includes('*') === false) && (v.remotes.includes(out.to) === false))) {
        out.warns.push(`Token ${token.label} has no access to ${out.to}`);
    }
    if (from.state.resources.arch !== to.state.resources.arch) {
        out.warns.push(`Different architecture: ${from.state.resources.arch} → ${to.state.resources.arch}, rebuild needed`);
    }

    // No reason to stop: it runs there all the same, and may be many times slower
    const [card, card_there] = [from, to].map(v => (v.state.resources.devices || {}).gpu);
    if ((service.devices || []).includes('gpu') && (card === 'open') && ['closed', 'none'].includes(card_there)) {
        out.warns.push(`${(card_there === 'closed') ? `GPU disabled on ${out.to}` : `No GPU on ${out.to}`}: runs on the CPU`);
    }
}

// The paths its own lines name that are here and not there, a program of the machine or a folder
// beside its own: nothing copies them, and it may need them
async function words_check(app, service, from, to, out)
{
    if ((service.type !== 'shell') || (service.image !== null)) {
        return;
    }
    const lines = [service.command].concat(service.argv || [], Object.values(service.env || {}), Object.values(service.lifecycle || {})).filter(v => typeof v === 'string');
    const moved = out.things.filter(v => v.path !== undefined).map(v => v.path).concat((out.folder === null) ? [] : [out.folder.from]);
    const words = Array.from(new Set(lines.flatMap(v => Array.from(v.matchAll(RE_PATHS), vv => vv[1])))).filter(v => (moved.some(vv => (v === vv) || v.startsWith(`${vv}/`)) === false));
    for (const word of words.slice(0, WORDS_LOOKED)) {
        const [here, there] = await Promise.all([from, to].map(v => disk_look(remote_disk(app, v), word).catch(() => null)));
        if ((here !== null) && (there === null)) {
            out.warns.push(`Missing on ${out.to}: ${word}`);
        }
    }
}

// The config with the move in it, read as it will be: whatever it refuses is said now
function config_check(app, service, out)
{
    if (app.config.path === undefined) {
        out.stops.push('No config file');
        return;
    }
    const json = JSON.parse(fs.readFileSync(app.config.path, 'utf8'));
    try {
        const changed = service_move_entry(json, service.name, out);
        config_from_file(app, json);
        for (const label of changed.dropped) {
            out.stays.push(`Forward ${label} removed: local port on ${out.to}`);
        }
    }
    catch (error) {
        out.stops.push(error.message);
    }
}

// 126 MB: three figures at most, as the page writes a size
function size_text(bytes)
{
    const units = ['B', 'KB', 'MB', 'GB', 'TB'];
    const at = Math.min(units.length - 1, Math.floor(Math.log(Math.max(1, bytes))/Math.log(1024)));
    const value = bytes/1024**at;
    return `${(value < 10) ? value.toFixed(1).replace('.0', '') : Math.round(value)} ${units[at]}`;
}

module.exports = service_move_plan;
