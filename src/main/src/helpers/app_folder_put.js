const app_address_of = require('./app_address_of');
const app_apply_config = require('./app_apply_config');
const app_boards_of = require('./app_boards_of');
const app_env_check = require('./app_env_check');
const app_env_of = require('./app_env_of');
const app_files_put = require('./app_files_put');
const app_tailnet_of = require('./app_tailnet_of');
const app_taking_said = require('./app_taking_said');
const app_token_refusal = require('./app_token_refusal');
const app_zip_items = require('./app_zip_items');
const boards_app_put = require('./boards_app_put');
const boards_app_remove = require('./boards_app_remove');
const config_file_save = require('./config_file_save');
const config_from_file = require('./config_from_file');
const config_locked = require('./config_locked');
const control_token_app_left = require('./control_token_app_left');
const control_token_app_made = require('./control_token_app_made');
const docker_container_name = require('./docker_container_name');
const docker_shell = require('./docker_shell');
const fs = require('fs');
const log_event = require('./log_event');
const path = require('path');
const program_devices = require('../../../helpers/program_devices');
const program_env = require('./program_env');
const remote_call = require('./remote_call');
const remote_can = require('./remote_can');
const remote_devices_refusal = require('./remote_devices_refusal');
const remote_disk = require('./remote_disk');
const remote_from_instance = require('./remote_from_instance');
const service_ensure_running = require('./service_ensure_running');
const service_env_kept = require('./service_env_kept');
const service_env_names = require('./service_env_names');
const service_env_settle = require('./service_env_settle');
const service_hold = require('./service_hold');
const service_replace = require('./service_replace');
const service_tail = require('./service_tail');
const service_version_folder = require('./service_version_folder');
const service_with_env_kept = require('./service_with_env_kept');
const service_zip_replace = require('./service_zip_replace');
const state_from_service = require('./state_from_service');
const stream = require('stream');
const tar_stream = require('./tar_stream');
const token_finds_secrets = require('./token_finds_secrets');
const token_sees_service = require('./token_sees_service');

const RE_NAME = /^[a-z0-9][a-z0-9_-]*$/;
// An image as docker is given one: node:26-alpine, ghcr.io/me/app:2, localhost:5000/app@sha256:…
const RE_IMAGE = /^[a-zA-Z0-9][a-zA-Z0-9_.:/@-]*$/;
// The port the app finds in PORT, inside its container: docker publishes it on a free one of the
// remote's loopback, so two apps never want the same
const PORT = 8080;
const STARTS = ['on_demand', 'always'];
// As app_folder_setup: a step may fetch everything the app needs, its image first
const STEP_TIMEOUT_MS = 600000;
// How many of the last lines a failure brings with it
const SAID_LINES = 40;
// Where a container of an app folder sees it (program_docker_argv)
const INSIDE = '/app';

// What a service of another kind is, in the New service form's words
const KIND_WORDS = {docker: 'a docker service', external: 'external', files: 'static files'};

// A small web app put on a remote by one call, and each new version of it: the zip of an app
// folder, as the page takes one. bin/run serves it on PORT, bin/configure and bin/build make it
// ready, and all three run in a container of the image named, which sees the app's folder and
// nothing else of the remote; bin/run is given a device of it too, where the call asks for one.
//
// A name serviceman has not seen becomes an app folder of that remote, at the names an app of
// files gets (app_files_put.hosts). It is set up before the config has it, so nothing starts one
// that is half ready, and the call is answered once the app answers. Whatever fails on the way
// leaves nothing: no entry, no container, no folder; what could not be taken away, its remote
// gone meanwhile, is said in the error. A name that is there takes the zip as a new version
// (service_zip_replace), its data/ kept.
//
// The folder that an app of this name left there as it was removed is its token's to take back
// (control_token_app_left): the new app goes in it as a new version would, data/ kept, and one that
// fails leaves the folder as it was. Any other folder with files in it is in the way.
//
//     given   {remote, image, title, start, beside, env_of}, each '' when not said, and devices, those of its
//             remote it is given, [] for none. For an app that is there only the remote is looked at,
//             and whether it asks for the video card, which an app that has none is given
//             (service_gpu_give): the others are its settings by then, and the owner's, as the boards
//             it is on are: a new app alone goes on those that have the app `beside` names
//             (boards_app_put).
//             And env, the variables it brings (app_env_read), {} for none: they are there before
//             bin/configure runs, and over those an app that is there has. env_of names the app that
//             those it then still lacks are copied from (app_env_of), for a new version too
//     zip     the path of the zip on this host's disk
//     token   the control token the call came with, undefined for the owner
//     signal  aborted when the sender hangs up: up to the start of the app, nothing is left of it.
//             A step on its way is heard to its end first
//
//     {service, made, back, remote, image, files, bytes, data_files, address, public, tailnet, boards, env, env_left}
//     back      whether it took back the folder it had before
//     boards    the names of the boards it is on
//     env       the names of the variables it has
//     env_left  those of env_of's app that were not copied; undefined without env_of
//
// What is thrown carries step, where it failed (check, send, configure, build or start), and
// said, the last lines of what ran there; of a new version that failed once it was in place, what
// service_replace says of it, kept among it.
async function app_folder_put(app, name, asked, zip, token, signal)
{
    // Asked again now that the zip is in, with nothing awaited before files_sending holds the
    // name: what another made of it meanwhile is theirs
    const given = call_check(app, name, asked, token);
    app.files_sending.add(name);
    try {
        const before = app.service_by_name[name];
        const done = (before === undefined) ? await app_make(app, name, given, zip, token, signal) : await version_put(app, before, given, zip, token, signal);
        await app.app_ports_lock;
        const out = Object.assign({made: (before === undefined), back: false, env_left: given.env_left}, done, where_of(app, service_there(app, name)));
        log_event(app, 'app_folder_put', {service: name, made: out.made, back: out.back || undefined, remote: out.remote, files: out.files, bytes: out.bytes, boards: out.boards, env_of: given.env_of || undefined, env_copied: given.env_copied});
        return out;
    }
    finally {
        app.files_sending.delete(name);
    }
}

// What is wrong with a call, as app_folder_put would say it, known before its zip is there: a
// zip nobody will take is not waited for
app_folder_put.check = async function (app, name, asked, token) {
    const given = call_check(app, name, asked, token);
    if (app.service_by_name[name] === undefined) {
        await place_of(app, name, given, token);
    }
};

// What fails is thrown the same by the other calls that start such an app (app_env_put,
// app_folder_rename), and a new name of one is looked at as a new app's is (app_folder_rename)
app_folder_put.failure = failure;
app_folder_put.name_check = name_check;
app_folder_put.place_free_check = place_free_check;
app_folder_put.container_remove = container_remove;
app_folder_put.where_of = where_of;

// Where an app that is there is and what it was given, as its calls answer it
function where_of(app, service)
{
    const remote = remote_from_instance(app, service, service.state.instances[0]);
    return Object.assign({service, remote: remote.name, image: service.image}, app_address_of(app, service), {tailnet: app_tailnet_of(app, service), boards: app_boards_of(app, service), env: service_env_names(app, service)});
}

function name_check(name)
{
    if (RE_NAME.test(name) === false) {
        throw failure(400, 'check', `Invalid name ${name}: only a-z, 0-9, - and _`);
    }
}

// What the call gives the app, with what it asks to be copied from another app in its env, or what is
// wrong with it as far as serviceman knows without asking the remote
function call_check(app, name, asked, token)
{
    name_check(name);
    const refused = app_token_refusal(app, token, name);
    if (refused !== null) {
        throw failure(403, 'check', `the token ${JSON.stringify(token.label)} ${refused}`);
    }
    if (app.files_sending.has(name)) {
        throw failure(409, 'check', `Busy: ${app_taking_said(app, name)}`);
    }
    const given = ([undefined, ''].includes(asked.env_of)) ? asked : env_copied(app, name, asked, token);
    if (app.service_by_name[name] !== undefined) {
        version_check(app, app.service_by_name[name], given, token);
    }
    return given;
}

// The call with the variables of the app it names in env_of among its own: env_copied their names, and
// env_left those that app has and gives to no other
function env_copied(app, name, asked, token)
{
    const {env, left} = app_env_of(app, token, name, asked.env_of, asked.env);
    return Object.assign({}, asked, {env, env_copied: Object.keys(env).filter(v => (Object.hasOwn(asked.env, v) === false)), env_left: left});
}

async function app_make(app, name, given, zip, token, signal)
{
    const made = await place_of(app, name, given, token);
    const read = await items_read(name, zip);
    const {remote, folder, entry, service, swap} = made;
    if (swap === null) {
        // Nothing of an app before is there, whoever it was of
        control_token_app_left.forget(app, remote.name, folder);
    }

    // What its steps print is kept with it from now on (service_said)
    app.apps_making[name] = service;
    try {
        // What an app of that name was given before is not this one's
        service_env_kept.write(app, name, null);
        service_env_kept.change(app, service, given.env);
        await step_run(service, 'send', signal, () => container_remove(app, remote, docker_container_name(service, 1)));
        if (swap === null) {
            await step_run(service, 'send', signal, () => files_send(app, remote, folder, read.items, signal));
        }
        else {
            await step_run(service, 'send', signal, () => folder_remove(app, remote, swap.fresh));
            await step_run(service, 'send', signal, () => files_send(app, remote, swap.fresh, read.items, signal));
            await step_run(service, 'send', signal, () => folder_take_back(app, swap));
        }
        for (const step of ['configure', 'build'].filter(v => read[v])) {
            await step_run(service, step, signal, () => line_run(app, remote, service, step));
        }
        await step_run(service, 'start', signal, () => config_locked(app, () => config_put(app, entry, given.beside, token, made)));
        await app_start(app, name);
    }
    catch (error) {
        const left = await app_unmake(app, made);
        if (left.length > 0) {
            error.message = `${error.message}. Not cleaned up: ${left.join(', ')}`;
        }
        throw error;
    }
    finally {
        delete app.apps_making[name];
    }
    if (swap !== null) {
        control_token_app_left.forget(app, remote.name, folder);
        await service_replace.old_version_remove(app, service, swap);
    }
    return {back: (swap !== null), remote: remote.name, files: read.files, bytes: read.bytes, data_files: read.data_files};
}

// Where a new app goes and what it is there, or why it cannot: {remote, folder, entry, service,
// in_config, swap}, entry its entry in the config file, service what serviceman reads of it, in_config
// whether the config has it by now, swap how it takes back the folder it had there before
// (service_replace.folder_swap), null for one that had none
async function place_of(app, name, given, token)
{
    const remote = remote_checked(app, given.remote, token);
    if (STARTS.concat(['']).includes(given.start) === false) {
        throw failure(400, 'check', `start: ${STARTS.join(' or ')} (got ${JSON.stringify(given.start)})`);
    }
    if (given.image === '') {
        throw failure(400, 'check', 'image required: ?remote=<name>&image=node:26-alpine');
    }
    if (RE_IMAGE.test(given.image) === false) {
        throw failure(400, 'check', `image: a docker image like node:26-alpine (got ${JSON.stringify(given.image)})`);
    }
    const odd = given.devices.find(v => (program_devices.DEVICES.includes(v) === false));
    if (odd !== undefined) {
        throw failure(400, 'check', `devices: ${program_devices.DEVICES.join(' or ')} (got ${JSON.stringify(odd)})`);
    }
    if (app.config.path === undefined) {
        throw failure(409, 'check', 'No config file');
    }
    await devices_check(app, remote, given.devices);
    const folder = path.posix.join(remote.state.resources.services, name);
    const entry = entry_of(app, name, folder, given);
    const item = (await config_locked(app, () => config_with(app, entry))).config.services.find(v => v.name === name);
    const service = Object.assign({}, item, {state: state_from_service(item)});
    const is_back = control_token_app_left(app, token, remote.name, folder) && ((await folder_read(app, remote, folder)).length > 0);
    await place_free_check(app, remote, service, is_back ? [] : [folder], token);
    app_env_check(app, remote, service, given.env);
    const swap = is_back ? {remote, folder, fresh: `${folder}.new`, old: `${folder}.old`, renames: [], data_dropped: false} : null;
    return {remote, folder, entry, service, in_config: false, swap};
}

// Nothing of another app may be there under the name of this one: neither a folder with files in it,
// nor a container, which its start would throw away, nor secrets, which a token's app would read
//
//     service  the app as it will be, its name and its folder (cwd) the new ones
//     folders  what it will have on that remote, which has to be free
async function place_free_check(app, remote, service, folders, token)
{
    if (token_finds_secrets(app, token, service.name)) {
        throw failure(409, 'check', `Secrets of ${service.name} already exist: delete them in Secrets`);
    }
    for (const folder of folders) {
        if ((await folder_read(app, remote, folder)).length > 0) {
            throw failure(409, 'check', `Folder in use: ${folder} on ${remote.name}`);
        }
    }
    for (const container of service.state.instances.map(v => docker_container_name(service, v.slot))) {
        if (await container_foreign(app, remote, container, service.cwd)) {
            throw failure(409, 'check', `Container ${container} already exists on ${remote.name}`);
        }
    }
}

// The remote gives what the app is not run without
async function devices_check(app, remote, devices)
{
    let refused;

    try {
        refused = await remote_devices_refusal(app, remote, devices);
    }
    catch (error) {
        throw failure(502, 'check', error.message);
    }
    if (refused !== '') {
        throw failure(409, 'check', refused);
    }
}

// The names in a folder of the remote, none for one that is not there
async function folder_read(app, remote, folder)
{
    try {
        return (await remote_disk(app, remote).list(folder)).items;
    }
    catch (error) {
        if (/ENOENT/.test(error.message)) {
            return [];
        }
        throw failure(502, 'check', error.message);
    }
}

// Whether docker there has a container of that name that is not of this folder. One of the folder,
// left by an app removed whose folder a person took away, holds nothing, and makes way for this app
async function container_foreign(app, remote, container, folder)
{
    const answer = await docker_shell(app, remote, ['inspect', '--format', '{{json .Mounts}}', container]);
    if (answer.ok === false) {
        return false;
    }
    return JSON.parse(answer.stdout).some(v => (v.Source === folder) && (v.Destination === INSIDE)) === false;
}

// Up once it answers: one the config has always up is on its way by itself, and this waits for it
async function app_start(app, name)
{
    const service = service_there(app, name);
    try {
        await service_ensure_running(app, service);
    }
    catch (error) {
        throw failure(502, 'start', error.message, await start_said(app, service));
    }
}

// An app that is there: its new version, through what the page's own does. One that fails once it is
// in place says itself what of it is told (service_replace)
async function version_put(app, service, given, zip, token, signal)
{
    // The apps a token's versions right is kept to say nothing of this right
    const caller = (token === undefined) ? undefined : Object.assign({}, token, {services: []});
    try {
        const has_env = (Object.keys(given.env).length > 0);
        const done = await service_zip_replace(app, service, zip, caller, signal, has_env ? given.env : undefined, undefined, given.devices.includes('gpu'));
        if (has_env) {
            await service_env_settle(app, service.name);
        }
        return {remote: remote_from_instance(app, service, service.state.instances[0]).name, files: done.files, bytes: done.bytes, data_files: done.data_files};
    }
    catch (error) {
        // Refused before anything of the app was touched, it was looked at and no more
        const step = ((error.step === undefined) && (error.status !== undefined)) ? 'check' : error.step;
        throw Object.assign(failure((error.status === undefined) ? 502 : error.status, step, error.message, error.said), (error.kept === undefined) ? {} : {kept: error.kept});
    }
}

// The last lines the program printed, as docker kept them; where it printed none, what was said of
// its start
async function start_said(app, service)
{
    const lines = await service_tail(app, service, service.state.instances[0], SAID_LINES).catch(() => []);
    return (lines.length > 0) ? lines : service.state.said.slice(-SAID_LINES);
}

// Whether an app that is there takes this call: it is an app folder run in an image, on the remote
// named if one is, a remote the token sees, and that remote is there to take it. One that runs on
// the remote itself is another right's: what is sent here sees no more of a remote than the app
function version_check(app, service, given, token)
{
    if (token_sees_service(token, service) === false) {
        throw failure(403, 'check', `the token ${JSON.stringify(token.label)} may not send a new version of ${service.name}: it runs on a remote the token does not see`);
    }
    if ((service.type !== 'shell') || (service_version_folder(service) === null)) {
        throw failure(409, 'check', `${service.name} is ${KIND_WORDS[service.type] || 'a program'}, not an app folder`);
    }
    if (service.image === null) {
        throw failure(409, 'check', `${service.name} runs in no image: use /api/v1/services/${service.name}/zip`);
    }
    if ((given.remote !== '') && (service.remotes.includes(given.remote) === false)) {
        throw failure(409, 'check', `${service.name} runs on ${service.remotes.join(', ')}, not on ${given.remote}`);
    }
    const remote = remote_from_instance(app, service, service.state.instances[0]);
    if (remote.state.phase !== 'online') {
        throw failure(409, 'check', `${remote.name} is offline`);
    }
    app_env_check(app, remote, service, given.env);
}

// The remote a new app goes to: one there is, seen by the token, online, its docker reached
function remote_checked(app, name, token)
{
    if (name === '') {
        throw failure(400, 'check', 'remote required: ?remote=<name>&image=<image>');
    }
    if ((token !== undefined) && (token.remotes.includes('*') === false) && (token.remotes.includes(name) === false)) {
        throw failure(403, 'check', `the token ${JSON.stringify(token.label)} may not see ${name}`);
    }
    const out = app.remote_by_name[name];
    if (out === undefined) {
        throw failure(400, 'check', `No remote named ${JSON.stringify(name)}`);
    }
    if (out.state.phase !== 'online') {
        throw failure(409, 'check', `${name} is offline`);
    }
    if ((out.state.resources === null) || (out.state.resources.docker === null)) {
        throw failure(409, 'check', `No Docker on ${name}`);
    }
    if ((remote_can(out, 'tar_put') === false) || (typeof out.state.resources.services !== 'string')) {
        throw failure(409, 'check', `Agent on ${name} is outdated`);
    }
    return out;
}

async function items_read(name, zip)
{
    try {
        return await app_zip_items(`${name}.zip`, zip, ['bin/run']);
    }
    catch (error) {
        throw failure(400, 'check', error.message);
    }
}

// The app as the New service form writes an app folder run in an image
function entry_of(app, name, folder, given)
{
    const hosts = app_files_put.hosts(app, name);
    return Object.assign({name}, (given.title === '') ? {} : {title: given.title}, {
        type: 'shell',
        remote: given.remote,
        image: given.image,
    }, (given.devices.length === 0) ? {} : {devices: given.devices}, {
        command: 'bin/run',
        cwd: folder,
        publish: Object.assign((hosts.length === 1) ? {host: hosts[0]} : {hosts}, {port: PORT}),
        policy: {start: (given.start === '') ? 'on_demand' : given.start},
    });
}

// bin/configure or bin/build, in a container of the app's image, its folder at /app
async function line_run(app, remote, service, step)
{
    const laid = service_with_env_kept(app, remote, service);
    const answer = await remote_call(app, remote, 'program_step', {service: service.name, cwd: service.cwd, line: `bin/${step}`, env: program_env(laid), env_kept: laid.env_kept, image: service.image, user: service.user}, STEP_TIMEOUT_MS);
    if (answer.ok === false) {
        throw new Error(`${service.name}: bin/${step} failed: ${answer.stderr || `code ${answer.code}`}`);
    }
}

// One step of a new app, not begun for a sender that hung up. What fails says the step, and what
// the app's lines printed so far, in the order they were printed: the agent says each as it comes,
// before its answer
async function step_run(service, step, signal, work)
{
    hung_up_check(service, step, signal);
    try {
        return await work();
    }
    catch (error) {
        hung_up_check(service, step, signal);
        if (error.step !== undefined) {
            throw error;
        }
        throw failure((error.status === undefined) ? 502 : error.status, step, error.message, service.state.said.slice(-SAID_LINES));
    }
}

function hung_up_check(service, step, signal)
{
    if (signal.aborted) {
        throw failure(499, step, `Upload interrupted`);
    }
}

// {json, config}: the config file with the app in it, read as serviceman reads it; what it refuses
// in the entry is the sender's to mend
async function config_with(app, entry)
{
    const json = JSON.parse(await fs.promises.readFile(app.config.path, 'utf8'));
    if ((json.services || []).some(v => (v.name === entry.name))) {
        throw failure(409, 'check', `Name ${entry.name} is taken`);
    }
    json.services = (json.services || []).concat([entry]);
    try {
        return {json, config: config_from_file(app, json)};
    }
    catch (error) {
        throw failure(400, 'check', error.message.replace(/^services\[\d+\]\./, ''));
    }
}

// The app in the config file, on the boards that have the app `beside` names, and on its token's
// list, from the same moment: a serviceman stopped before the app answers finds it the token's
// still. Taken out of the config, it leaves the list (control_tokens_apps_sweep)
async function config_put(app, entry, beside, token, made)
{
    const {json} = await config_with(app, entry);
    boards_app_put(app, json, entry.name, beside);
    const config = config_from_file(app, json);
    await config_file_save(app.config.path, `${JSON.stringify(json, null, 4)}\n`);
    made.in_config = true;
    await app_apply_config(app, config);
    control_token_app_made(app, token, entry.name);
}

// A new app that failed on its way: out of the config and stopped, where it had come so far, its
// container, its folder and its variables deleted; a folder it took back is as it was before it, and
// still its token's to take back. Each is tried whatever became of the one before.
// What cannot be taken away now is in the log, and named here for the answer
async function app_unmake(app, made)
{
    const {remote, folder, entry, swap} = made;
    const out = [];
    async function undo(what, work) {
        try {
            await work();
        }
        catch (error) {
            out.push(what);
            log_event(app, 'app_folder_unmake_error', {service: entry.name, left: what, reason: error.message});
        }
    }
    if (made.in_config) {
        const service = app.service_by_name[entry.name] || made.service;
        await undo('its entry in the config', () => config_locked(app, () => config_take(app, entry.name)));
        await undo(`its container on ${remote.name}`, () => service_hold(app, service, 'it never answered, and is taken away', () => container_remove(app, remote, docker_container_name(service, 1))));
    }
    if (swap === null) {
        await undo(`${folder} on ${remote.name}`, () => folder_remove(app, remote, folder));
    }
    else {
        await undo(`its files in ${folder} on ${remote.name}`, () => folder_give_back(app, swap));
    }
    await undo('its variables', async () => service_env_kept.write(app, entry.name, null));
    return out;
}

async function config_take(app, name)
{
    const json = JSON.parse(await fs.promises.readFile(app.config.path, 'utf8'));
    json.services = json.services.filter(v => (v.name !== name));
    boards_app_remove(json, name);
    const config = config_from_file(app, json);
    await config_file_save(app.config.path, `${JSON.stringify(json, null, 4)}\n`);
    await app_apply_config(app, config);
}

// The container with what docker itself made for it; one that was never made is as good
async function container_remove(app, remote, container)
{
    const answer = await docker_shell(app, remote, ['rm', '--force', '--volumes', container]);
    if ((answer.ok === false) && (/no such container/i.test(answer.stderr) === false)) {
        throw new Error(`docker rm failed: ${answer.stderr}`);
    }
}

async function files_send(app, remote, folder, items, signal)
{
    await remote_disk(app, remote).write_tar(folder, stream.addAbortSignal(signal, tar_stream(items)));
}

// The new files, which wait beside the folder, in its place, with the data/ that is in it
async function folder_take_back(app, swap)
{
    await service_replace.folder_check(app, swap);
    await service_replace.folder_swap(app, swap);
}

// The folder as it was before its new files, and those gone: as far as they had come, which may be
// beside it alone
async function folder_give_back(app, swap)
{
    await service_replace.folder_swap_undo(app, swap);
    await folder_remove(app, swap.remote, swap.fresh);
}

async function folder_remove(app, remote, folder)
{
    try {
        await remote_disk(app, remote).remove(folder);
    }
    catch (error) {
        if (/ENOENT/.test(error.message) === false) {
            throw error;
        }
    }
}

// The app as the config has it, or the word that somebody removed it while it was on its way
function service_there(app, name)
{
    const out = app.service_by_name[name];
    if (out === undefined) {
        throw failure(409, 'start', `${name} removed during the upload`);
    }
    return out;
}

function failure(status, step, text, said)
{
    return Object.assign(new Error(line_of(text)), {status, step, said: (said === undefined) ? [] : said});
}

// What failed in one line. What a command printed may be many, and is in said: of those, the last
// is where it says why
//
//     line_of('docker run failed: Trying to pull node:99...\nError: manifest unknown')
//     'docker run failed: Error: manifest unknown'
function line_of(text)
{
    const lines = text.split('\n').filter(v => (v.trim() !== ''));
    const head = (lines.length > 1) ? /^.*? failed: /.exec(lines[0]) : null;
    const line = (head === null) ? String(lines[0]) : `${head[0]}${lines[lines.length - 1]}`;

    // A command that failed without a word on stderr
    return line.replace(/:\s*$/, '');
}

module.exports = app_folder_put;
