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
const program_devices = require('../../../helpers/program_devices');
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
        out.stops.push(`${out.service} is given ${program_devices.needs_of(service.devices).join(', ')}, and ${no_devices}`);
        return out;
    }
    Object.assign(out, await service_move_things(app, service, from));
    const homes = await homes_of(app, from, to);
    if (is_shared_folder(service, homes)) {
        out.stops.push(`its compose file is in ${service.cwd}, which holds more than ${service.name}: put it into a folder of its own first`);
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
        return `no remote named ${out.to} is in the config`;
    }
    if (from === to) {
        return `${out.service} runs on ${out.to} already`;
    }
    if (from.state.phase !== 'online') {
        return `${out.from} is not connected, and its files are there: move it once ${out.from} is back`;
    }
    if (to.state.phase !== 'online') {
        return `${out.to} is not connected`;
    }
    for (const remote of [from, to]) {
        if ((remote_can(remote, 'copy_exact') === false) || (remote_can(remote, 'box') === false)) {
            return `the agent on ${remote.name} is from before moves; it updates itself within a minute, and its page says how it stands`;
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
        out.stops.push(compose ? `Docker on ${out.to} has no Compose, which ${out.service} is run with: apt-get install docker-compose-v2` : `${out.service} runs in Docker, and ${out.to} has none that answers: ${error.message}`);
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
        out.stops.push('its folder there is a path from /');
        return;
    }
    if ((service.type === 'docker') && (path.posix.basename(wanted) !== path.posix.basename(before))) {
        out.stops.push(`compose names its containers and its volumes after the folder: keep the name ${path.posix.basename(before)} for it`);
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
            out.stops.push(`a docker volume named ${thing.volume} is on ${out.to} already, and nothing says that it is ${out.service}'s: take it away there, or rename it`);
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
        out.stops.push(`${thing.to} is on ${out.to} already, and is not empty: pick another folder for it, or run it in the one there`);
    }
    if ((thing.kind === 'outside') && (thing.there === 'other') && (is_used(asked, thing.to) === false)) {
        out.stops.push(`${thing.to} is on ${out.to} already: say that ${out.service} is to use the one there, or take it away there first`);
    }
    if ((thing.kind === 'kept') && (thing.there === 'other')) {
        out.stops.push(`${thing.to} is there already on ${out.to}, left by an app of that name before: take it away there`);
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
                out.warns.push(`${mount.path} is a disk of its own on ${out.from}: what is on it goes into the folder there`);
            }
            continue;
        }
        const itself = (thing.kind === 'outside') && (mount.path === thing.path);
        const then = itself ? `mount it on ${out.to} at ${thing.to} too, and use the one there` : `take it off first, and mount it on ${out.to} after the move`;
        out.stops.push(`${mount.path} on ${out.from} is a folder of another machine, mounted there: ${then}`);
    }
}

async function project_check(app, to, out)
{
    if (out.project === undefined) {
        return;
    }
    const other = await compose_project_elsewhere(app, to, out.project, out.folder.to);
    if (other !== '') {
        out.stops.push(`a compose project named ${out.project} is on ${out.to} already, in ${other}, and compose would take its containers for ${out.service}'s: take it down there, or give this one a name of its own in its compose file`);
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
            const who = (out.get(port) === '') ? 'something' : out.get(port);
            plan.stops.push(`port ${port} is taken on ${plan.to}, by ${who}: give ${plan.service} another port first, or stop that one`);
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
            out.stops.push(`it reads the database ${databases} of ${name}, which stays on ${server.remote}, and a container on ${out.to} cannot reach it there: make the database on ${out.to}, and pick that one in its Data tab first`);
            continue;
        }
        const brought = app.config.forwards.some(v => (v.database === name) && (v.to.here === false) && (v.to.remote === out.to) && (v.to.port !== null) && (v.off === false));
        out.stays.push(`its database ${databases} stays in ${name} on ${server.remote}, and ${out.to} reaches it through ${brought ? 'the forward that is there' : 'a forward made with the move'}`);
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
            out.stops.push(`${out.to} has no room for it: its files take ${size_text(place.bytes)}, and ${size_text(room.bytes_free)} is free there`);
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
        out.warns.push(`${other.name} uses ${other.at} too, and stays on ${out.from}: each has a copy of its own from then on`);
    }
    for (const mount of app.config.mounts.filter(v => (v.from.remote === out.from) && holds(v.from.path))) {
        out.warns.push(`the mount ${mount.label} shows a folder that goes, and goes on showing the one on ${out.from}`);
    }
    for (const dir of (from.log_dirs || []).filter(v => holds(v.path))) {
        out.warns.push(`its logs in ${dir.path} are read on ${out.from}: tell ${out.to} to read them there, on its Logs tab`);
    }
    for (const token of control_tokens_read(app).filter(v => (v.revoked_at === undefined) && (v.services || []).includes(service.name) && (v.remotes.includes('*') === false) && (v.remotes.includes(out.to) === false))) {
        out.warns.push(`the token ${token.label}, which sends its new versions, does not see ${out.to}: give it that machine, or it is refused`);
    }
    if (from.state.resources.arch !== to.state.resources.arch) {
        out.warns.push(`${out.from} is ${from.state.resources.arch} and ${out.to} ${to.state.resources.arch}: what it built for the one does not run on the other`);
    }

    // No reason to stop: it runs there all the same, and may be many times slower
    const [card, card_there] = [from, to].map(v => (v.state.resources.devices || {}).gpu);
    if ((service.devices || []).includes('gpu') && (card === 'open') && ['closed', 'none'].includes(card_there)) {
        out.warns.push(`it computes on the video card of ${out.from}, and ${out.to} ${(card_there === 'closed') ? 'keeps its own closed, which its page opens' : 'has none for an app'}: without one it computes on the processor`);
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
            out.warns.push(`it names ${word}, which is on ${out.from} and not on ${out.to}`);
        }
    }
}

// The config with the move in it, read as it will be: whatever it refuses is said now
function config_check(app, service, out)
{
    if (app.config.path === undefined) {
        out.stops.push('serviceman runs without a config file');
        return;
    }
    const json = JSON.parse(fs.readFileSync(app.config.path, 'utf8'));
    try {
        const changed = service_move_entry(json, service.name, out);
        config_from_file(app, json);
        for (const label of changed.dropped) {
            out.stays.push(`the forward ${label} is let go: its port is on ${out.to} by itself then`);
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
