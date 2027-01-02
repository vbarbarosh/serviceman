const app_apply_config = require('./app_apply_config');
const app_files_rename = require('./app_files_rename');
const app_folder_put = require('./app_folder_put');
const app_taking_said = require('./app_taking_said');
const config_file_save = require('./config_file_save');
const config_from_file = require('./config_from_file');
const config_locked = require('./config_locked');
const docker_container_name = require('./docker_container_name');
const fs = require('fs');
const is_service_up = require('./is_service_up');
const last_line = require('../../../helpers/last_line');
const log_event = require('./log_event');
const path = require('path');
const remote_candidates = require('./remote_candidates');
const remote_disk = require('./remote_disk');
const secrets_file_remove = require('./secrets_file_remove');
const service_ensure_running = require('./service_ensure_running');
const service_env_kept = require('./service_env_kept');
const service_hold = require('./service_hold');
const service_move_entry = require('./service_move_entry');
const service_move_refusal = require('./service_move_refusal');
const service_phase = require('./service_phase');
const service_rename_ties = require('./service_rename_ties');
const service_start_said = require('./service_start_said');
const service_storage_rename = require('./service_storage_rename');
const service_version_folder = require('./service_version_folder');

// How many of the last lines a start that failed printed go with the error
const SAID_LINES = 40;
// An app's folder, and what stands beside it and is the app's too: a version that did not work, or the
// one before (service_replace)
const FOLDERS = ['', '.new', '.old'];

// An app folder run in an image given another name, another title or both, its token's or the owner's
// wish (PATCH /api/v1/apps/<name>). The old name is free from then on, in serviceman and on the
// remote: the app's folder there, <services>/<name>, has the new one, and so has what it stores
// beside it (service_storage_rename); its container is made again under it. All that is kept under its
// name goes with it, as with any service renamed (service_rename_ties), and so do its addresses
// (app_files_rename) and the lines of the config that name its folder. A folder of another name, one
// a person chose, stays where it is.
//
// One that is up is stopped for it and is up again, answering, when this is over; one that is not
// stays so. A visitor who comes meanwhile waits, and gets the app.
//
//     given   {name, title}, each undefined where the call does not say it; title '' takes it away
//     token   the control token the call came with, undefined for the owner
//
// Answers where it is now (app_folder_put.where_of). A new title alone, and a name and a title it has
// already, touch nothing on its remote.
//
// What is thrown carries status, step and said, as app_folder_put's does. step is where it failed:
//
//     check    nothing was touched
//     stop     it was being stopped
//     rename   its folder and its config were being given the new name
//     start    it was started under it, and its answer waited for; said is what it printed
//
// From stop on the app is put back first: its old name, its folder, its config, and running where it
// was up. The error says what became of it.
async function app_folder_rename(app, name, given, token)
{
    const service = call_check(app, name, given);
    const after = (given.name === undefined) ? name : given.name;
    const title = (given.title === undefined) ? undefined : given.title.trim();
    if ((after === name) && ((title === undefined) || ((title || name) === service.title))) {
        return app_folder_put.where_of(app, service);
    }

    // Both names are held from here on, with nothing awaited since they were looked at: no zip, no
    // variable and no other rename comes for either meanwhile
    const work = (after === name) ? 'changing title' : `renaming to ${after}`;
    for (const item of [name, after]) {
        app.files_sending.add(item);
        app.apps_renaming.add(item);
    }
    service.state.work = work;
    try {
        if (after === name) {
            await config_locked(app, () => title_change(app, name, title));
        }
        else {
            await name_change(app, service, {before: name, after, title, entry: null, env: service_env_kept(app, name), remotes: remote_candidates(app, service), moves: [], paths: [], is_done: false}, token, work);
        }
        await app.app_ports_lock;
        return app_folder_put.where_of(app, service_there(app, after));
    }
    finally {
        for (const item of [name, after]) {
            app.files_sending.delete(item);
            app.apps_renaming.delete(item);
            const now = app.service_by_name[item];
            if ((now !== undefined) && (now.state.work === work)) {
                Object.assign(now.state, {work: null, doing: null});
            }
        }
    }
}

// The app, or what is wrong with the call as far as serviceman knows without asking the remote
function call_check(app, name, given)
{
    const fields = ['name', 'title'].filter(v => (given[v] !== undefined));
    if ((fields.length === 0) || fields.some(v => (typeof given[v] !== 'string'))) {
        throw failure(400, 'check', 'Invalid body: name, title or both, each a text');
    }
    if (given.name !== undefined) {
        app_folder_put.name_check(given.name);
    }
    const held = [name, given.name].find(v => app.files_sending.has(v));
    if (held !== undefined) {
        throw failure(409, 'check', `Busy: ${app_taking_said(app, held)}`);
    }
    const service = app.service_by_name[name];
    if (service === undefined) {
        throw failure(404, 'check', `No app named ${name}`);
    }
    if (service.state.work !== null) {
        throw failure(409, 'check', `Busy: ${service.state.work}`);
    }
    if (app.config.path === undefined) {
        throw failure(409, 'check', 'No config file');
    }
    if ([undefined, name].includes(given.name)) {
        return service;
    }
    if (app.service_by_name[given.name] !== undefined) {
        throw failure(409, 'check', taken_said(given.name));
    }
    const remotes = remote_candidates(app, service);
    const away = remotes.find(v => (v.state.phase !== 'online'));
    if ((away !== undefined) || (remotes.length === 0)) {
        throw failure(409, 'check', (away === undefined) ? `No remote for ${name}` : `${away.name} is offline`);
    }
    return service;
}

// The title alone. The definition is changed where it stands, as service_gpu_give changes one: another
// in its place would cut whoever the app is answering
async function title_change(app, name, title)
{
    const json = JSON.parse(await fs.promises.readFile(app.config.path, 'utf8'));
    const entry = (json.services || []).find(v => (v.name === name));
    if (entry === undefined) {
        throw failure(409, 'check', `Removed meanwhile: ${name}`);
    }
    title_put(entry, title);
    const config = config_checked(app, json);
    await config_file_save(app.config.path, `${JSON.stringify(json, null, 4)}\n`);

    // Both the next save looks at, to tell which apps it changed (app_apply_config)
    for (const item of [app.service_by_name[name], app.config.services.find(v => (v.name === name))]) {
        item.title = config.services.find(v => (v.name === name)).title;
    }
    log_event(app, 'app_title_put', {service: name});
}

// The new name, on its remote and in the config, and the app up under it where it was up
//
//     change = {before, after, title, entry, env, remotes, moves: [{remote, from, to}], paths: [[from, to]], is_done}
//     entry    its entry in the config to write as it is, on the way back; null for the one there,
//              with the new name in it
//     env      the variables kept for it, as they were
//     moves    what has to take the new name on a remote; paths, what of it the config may name
//     is_done  whether the config has the new name by now
async function name_change(app, service, change, token, work)
{
    const {before, after} = change;
    await change_check(app, service, change, token);
    const was_up = is_service_up(service_there(app, before));
    let step = 'stop';
    log_event(app, 'app_folder_rename_begin', {service: before, name: after, remote: change.remotes.map(v => v.name), was: service_phase(service_there(app, before))});
    try {
        const held = service_there(app, before);
        Object.assign(held.state, {work, doing: work});
        await service_hold(app, held, `renaming to ${after}`, async function () {
            step = 'rename';
            await carry(app, held, change);
        });
        const named = service_there(app, after);
        Object.assign(named.state, {work, doing: work});
        if (was_up) {
            step = 'start';
            await service_ensure_running(app, named);
        }
    }
    catch (error) {
        const failed = await name_back(app, change, was_up, step, error);
        log_event(app, 'app_folder_rename_end_error', {service: before, name: after, step, reason: failed.message});
        throw failed;
    }
    log_event(app, 'app_folder_rename_end_ok', {service: before, name: after, was_up});
}

// All that may stand in the way, asked before anything is touched, and with it what there is to move
async function change_check(app, service, change, token)
{
    const {before, after, remotes} = change;
    const folder = service_version_folder(service);
    const is_moved = remotes.every(v => (folder === path.posix.join(String((v.state.resources || {}).services), before)));
    const renamed = Object.assign({}, service, {name: after, cwd: is_moved ? path.posix.join(path.posix.dirname(folder), after) : folder});
    if (is_moved) {
        change.paths = [[folder, renamed.cwd]];
    }
    await config_locked(app, () => config_renamed(app, change));
    try {
        for (const remote of remotes) {
            const own = [];
            for (const end of (is_moved ? FOLDERS : [])) {
                if (await is_there(app, remote, `${folder}${end}`)) {
                    own.push({remote, from: `${folder}${end}`, to: `${renamed.cwd}${end}`});
                }
            }
            await app_folder_put.place_free_check(app, remote, renamed, Array.from(new Set((is_moved ? [renamed.cwd] : []).concat(own.map(v => v.to)))), token);
            await mounts_check(app, before, own);
            change.moves.push(...own);
        }
        change.moves.push(...await service_storage_rename.moves(app, service, after));
    }
    catch (error) {
        throw (error.step === undefined) ? failure(error.status || 502, 'check', error.message) : error;
    }
}

// A disk or a folder of another remote mounted in the app's folder would go on under a path that
// whatever mounts it does not know
async function mounts_check(app, name, moves)
{
    for (const {remote, from} of moves) {
        const [mount] = await remote_disk(app, remote).mounts(from);
        if (mount !== undefined) {
            throw failure(409, 'check', `Mount in the folder of ${name}: ${mount.path} on ${remote.name}`);
        }
    }
}

// The app from one name to the other, while nothing of it runs and nothing starts it: what fails
// before the config is saved leaves it as it was, and what fails after that is there to go back from
// (is_done)
async function carry(app, service, change)
{
    for (const remote of change.remotes) {
        for (const name of [change.before, change.after]) {
            await name_free(app, remote, Object.assign({}, service, {name}));
        }
    }
    await config_locked(app, async function () {
        const {json, config, ties, entry} = await config_renamed(app, change);
        await moves_do(app, change.moves);
        try {
            await config_file_save(app.config.path, `${JSON.stringify(json, null, 4)}\n`);
        }
        catch (error) {
            throw left_said(error, await moves_undo(app, change.moves));
        }
        Object.assign(change, {is_done: true, entry});
        ties();
        await app_apply_config(app, config, {renamed: {[change.before]: change.after}});
    });
}

// Its containers and the file of its secrets under that name, which its next start makes again
async function name_free(app, remote, service)
{
    for (const instance of service.state.instances) {
        await app_folder_put.container_remove(app, remote, docker_container_name(service, instance.slot));
    }
    await secrets_file_remove(app, remote, service);
}

// The config file with the app under its new name, found good: {json, config, ties, entry}, ties what
// moves all that is kept under its name once the file is saved, entry its entry as it was
async function config_renamed(app, change)
{
    const {before, after} = change;
    const text = await fs.promises.readFile(app.config.path, 'utf8');
    const json = JSON.parse(text);
    const at = (json.services || []).findIndex(v => (v.name === before));
    if (at === -1) {
        throw failure(409, 'check', `Removed meanwhile: ${before}`);
    }
    if (json.services.some(v => (v.name === after))) {
        throw failure(409, 'check', taken_said(after));
    }
    const entry = JSON.parse(JSON.stringify(json.services[at]));
    paths_rename(json, change);
    json.services[at] = (change.entry === null) ? entry_renamed(app, json.services[at], change) : change.entry;
    const ties = service_rename_ties(app, json, before, after);
    const moving = service_move_refusal(app, text, json);
    if (moving !== null) {
        throw failure(409, 'check', moving);
    }
    return {json, config: config_checked(app, json), ties, entry};
}

// What the config refuses is the caller's to mend, as it is of a new app
function config_checked(app, json)
{
    try {
        return config_from_file(app, json);
    }
    catch (error) {
        throw failure(400, 'check', error.message.replace(/^services\[\d+\]\./, ''));
    }
}

function entry_renamed(app, entry, change)
{
    const out = Object.assign(JSON.parse(JSON.stringify(entry)), {name: change.after});
    title_put(out, change.title);
    app_files_rename(app, entry, out);
    return out;
}

function title_put(entry, title)
{
    if (title === '') {
        delete entry.title;
    }
    else if (title !== undefined) {
        entry.title = title;
    }
}

// The app's folder wherever the config names it on its remote: in its own entry, in that of a service
// beside it which is given a folder of the app, a file browser say, in a mount, in a forward of a
// socket and among the folders of logs
function paths_rename(json, {before, remotes, paths})
{
    const names = remotes.map(v => v.name);
    for (const entry of json.services) {
        const on = (entry.remotes === undefined) ? [entry.remote] : entry.remotes;
        if ((entry.name !== before) && (on.every(v => names.includes(v)) === false)) {
            continue;
        }
        for (const field of service_move_entry.FIELDS.filter(v => (entry[v] !== undefined))) {
            entry[field] = service_move_entry.paths_put(entry[field], paths);
        }
    }
    for (const end of (json.mounts || []).concat(json.forwards || []).flatMap(v => [v.from, v.to]).filter(v => names.includes(v.remote))) {
        for (const field of ['path', 'socket'].filter(v => (end[v] !== undefined))) {
            end[field] = service_move_entry.paths_put(end[field], paths);
        }
    }
    for (const remote of json.remotes.filter(v => (names.includes(v.name) && (v.log_dirs !== undefined)))) {
        remote.log_dirs = service_move_entry.paths_put(remote.log_dirs, paths);
    }
}

// Every one of them, or none
async function moves_do(app, moves)
{
    const begun = [];
    try {
        for (const move of moves) {
            begun.push(move);
            const disk = remote_disk(app, move.remote);

            // A rename takes the place of nothing, and an empty folder is in nobody's way
            if (await is_there(app, move.remote, move.to) && ((await disk.list(move.to)).items.length === 0)) {
                await disk.remove(move.to);
            }
            await disk.rename(move.from, move.to);
        }
    }
    catch (error) {
        throw left_said(error, await moves_undo(app, begun));
    }
}

// Each that is at its new place put back, one whose answer never came too. Gives those that could not
// be looked at or put back
async function moves_undo(app, moves)
{
    const out = [];
    for (const {remote, from, to} of moves.slice().reverse()) {
        try {
            if (await is_there(app, remote, from) === false) {
                await remote_disk(app, remote).rename(to, from);
            }
        }
        catch (error) {
            out.push(`${from} on ${remote.name}`);
            log_event(app, 'app_folder_rename_back_error', {remote: remote.name, left: to, reason: error.message});
        }
    }
    return out;
}

function left_said(error, left)
{
    return (left.length === 0) ? error : Object.assign(new Error(`${error.message} — not put back: ${left.join(', ')}`), {status: error.status});
}

// A rename that failed on its way, and the app under its old name again, up where it was: the error
// that says both
async function name_back(app, change, was_up, step, error)
{
    const {before, after} = change;
    log_event(app, 'app_folder_rename_back', {service: before, name: after, step, reason: last_line(error.message)});

    // Before its container goes: what it printed is there
    const there = app.service_by_name[after] || app.service_by_name[before];
    const said = ((step === 'start') && (there !== undefined)) ? await service_start_said(app, there, SAID_LINES) : [];
    const refused = (change.is_done && (there !== undefined)) ? await carry_back(app, there, change) : '';
    const what = (step === 'start') ? `Start as ${after} failed` : `Rename to ${after} failed`;
    const kept = await kept_said(app, change, was_up, refused);
    return failure(error.status || 502, step, `${what}, ${kept}: ${reason_said(after, reason_said(before, error.message))}`, said);
}

// The way back, once the config has the new name: '' when the app has its old one, or why it does not
async function carry_back(app, service, change)
{
    const {before, after, entry, env, remotes} = change;
    const way = {before: after, after: before, entry, remotes, moves: change.moves.map(v => ({remote: v.remote, from: v.to, to: v.from})), paths: change.paths.map(v => [v[1], v[0]]), is_done: false};
    try {
        await service_hold(app, service, `renaming back to ${before}`, async function () {
            await carry(app, service, way);

            // What is kept under its name may have been moved in part
            service_env_kept.write(app, before, env);
        });
        return '';
    }
    catch (error) {
        log_event(app, 'app_folder_rename_back_error', {service: after, name: before, reason: error.message});
        return reason_said(after, error.message);
    }
}

// Which name it has after all that, in words, and started under the old one where it was up
async function kept_said(app, {before, after}, was_up, refused)
{
    const service = app.service_by_name[before];
    if (service !== undefined) {
        return was_up ? await started_said(app, service) : `still ${before}`;
    }
    return ((refused === '') || (app.service_by_name[after] === undefined)) ? `${before} removed meanwhile` : `now named ${after} (${refused})`;
}

// The app started again under its old name, and how that went in words
async function started_said(app, service)
{
    try {
        await service_ensure_running(app, service);
        return `running as ${service.name}`;
    }
    catch (error) {
        return `${service.name} not running (${reason_said(service.name, error.message)})`;
    }
}

// A reason without the app's name before it, which the line has already
function reason_said(name, text)
{
    return text.startsWith(`${name}: `) ? text.slice(name.length + 2) : text;
}

async function is_there(app, remote, file)
{
    try {
        await remote_disk(app, remote).stat(file);
        return true;
    }
    catch (error) {
        if (/ENOENT/.test(error.message) === false) {
            throw error;
        }
        return false;
    }
}

// The app as the config has it, or the word that somebody removed it meanwhile
function service_there(app, name)
{
    const out = app.service_by_name[name];
    if (out === undefined) {
        throw failure(409, 'check', `Removed meanwhile: ${name}`);
    }
    return out;
}

function taken_said(name)
{
    return `Name ${name} is taken`;
}

function failure(status, step, text, said)
{
    return app_folder_put.failure(status, step, text, said);
}

module.exports = app_folder_rename;
