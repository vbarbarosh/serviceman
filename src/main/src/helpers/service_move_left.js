const docker_container_name = require('./docker_container_name');
const docker_folder_argv = require('./docker_folder_argv');
const docker_shell = require('./docker_shell');
const log_event = require('./log_event');
const path = require('path');
const reason_from_answer = require('../../../helpers/reason_from_answer');
const remote_call = require('./remote_call');
const remote_disk = require('./remote_disk');
const service_compose_folder = require('./service_compose_folder');
const service_move_used = require('./service_move_used');
const service_moves = require('./service_moves');

// What is set aside meanwhile stands beside itself under this
const ASIDE = '.before-move';
// A delete walks the whole folder
const REMOVE_TIMEOUT_MS = 600000;

// What a move leaves on a machine (service_move). Nothing of a service is deleted because it moved:
// what it had stays on the machine it left, and its page says what that is until somebody deletes it
// there or puts the note away. Moved back, it finds it: that is older than what comes, and is set
// aside for it until the service answers.
//
//     service_move_left.aside(app, move)     what it left on the machine it goes to, out of the way
//     service_move_left.keep(app, move)      it answers there: what it had on the old one is written
//                                            down, and what was set aside goes
//     service_move_left.undo(app, move)      given up: what was copied goes, what was set aside is back
//     service_move_left.remove(app, name, machine)    deleted there, asked by a person
//     service_move_left.put_away(app, name, machine)  left there, and said no more
const service_move_left = {
    aside: async function (app, move) {
        const remote = app.remote_by_name[move.to];
        const left = move.things.filter(v => v.bring && (v.there === 'left'));
        if ((left.length === 0) || (move.aside.length > 0)) {
            return;
        }
        await containers_remove(app, remote, app.service_by_name[move.service], (move.folder === null) ? null : move.folder.to);
        for (const thing of left.filter(v => v.kind === 'volume')) {
            await docker_or_throw(app, remote, ['volume', 'rm', '--force', thing.volume]);
        }
        const paths = left.filter(v => v.kind !== 'volume').map(v => v.to);
        for (const full of paths.filter(v => (paths.some(vv => (vv !== v) && v.startsWith(`${vv}/`)) === false))) {
            await remote_call(app, remote, 'fs_rename', {from: full, to: `${full}${ASIDE}`});
            move.aside.push(full);
            service_moves.write(app);
        }
    },
    keep: async function (app, move) {
        const [from, to] = [move.from, move.to].map(v => app.remote_by_name[v]);
        const service = app.service_by_name[move.service];
        const moves = service_moves(app);
        const others = (moves.left[move.service] || []).filter(v => (v.machine !== move.to) && (v.machine !== move.from));
        const things = move.things.filter(v => v.bring).map(v => ({kind: v.kind, path: v.path, volume: v.volume, way: v.way, bytes: v.bytes}));
        const compose = (service_compose_folder(service) === null) ? null : move.folder.from;
        moves.left[move.service] = others.concat((things.length === 0) ? [] : [{machine: move.from, at: Date.now(), compose, project: move.project, box: is_boxed(service), things}]);
        if (moves.left[move.service].length === 0) {
            delete moves.left[move.service];
        }
        service_moves.write(app);
        await quietly(app, move, () => containers_rest(app, from, service, compose));
        await quietly(app, move, () => secrets_remove(app, from, move.service));
        for (const full of move.aside) {
            await quietly(app, move, () => path_remove(app, to, `${full}${ASIDE}`, is_boxed(service)));
        }
    },
    undo: async function (app, move) {
        const remote = app.remote_by_name[move.to];
        const service = app.service_by_name[move.service];
        const begun = move.things.filter(v => v.bring && (v.copy !== undefined));
        if (begun.length === 0) {
            return;
        }
        try {
            // Those its start made there, if it came that far, before their folder goes from under them
            await containers_remove(app, remote, service, (move.folder === null) ? null : move.folder.to);
            const paths = begun.filter(v => v.kind !== 'volume').map(v => v.to);
            for (const full of paths.filter(v => (paths.some(vv => (vv !== v) && v.startsWith(`${vv}/`)) === false))) {
                await path_remove(app, remote, full, is_boxed(service));
            }
            for (const thing of begun.filter(v => v.kind === 'volume')) {
                await docker_or_throw(app, remote, ['volume', 'rm', '--force', thing.volume]);
            }
            for (const full of move.aside) {
                await remote_call(app, remote, 'fs_rename', {from: `${full}${ASIDE}`, to: full});
            }
        }
        catch (error) {
            // The machine is away, say: what is there is said, and may be deleted later
            const moves = service_moves(app);
            const things = begun.map(v => ({kind: v.kind, path: (v.kind === 'volume') ? undefined : v.to, volume: v.volume, way: v.way, bytes: v.bytes}));
            moves.left[move.service] = (moves.left[move.service] || []).filter(v => v.machine !== move.to).concat([{machine: move.to, at: Date.now(), compose: null, box: is_boxed(service), things, error: error.message}]);
            log_event(app, 'service_move_undo_error', {service: move.service, remote: move.to, reason: error.message});
        }
    },
    remove: async function (app, name, machine) {
        const moves = service_moves(app);
        const left = (moves.left[name] || []).find(v => v.machine === machine);
        const remote = app.remote_by_name[machine];
        if ((left === undefined) || (remote === undefined)) {
            throw Object.assign(new Error(`nothing of ${name} is left on ${machine} that serviceman knows of`), {status: 404});
        }
        const own = left.things.filter(v => v.kind !== 'outside');
        const used = await service_move_used(app, app.service_by_name[name], remote, left, own);
        if (used !== '') {
            throw Object.assign(new Error(used), {status: 409});
        }
        if (left.compose !== null) {
            // As by hand, in its folder: its containers, their network and the volumes it names
            await docker_or_throw(app, remote, ['compose', '--project-directory', left.compose, 'down', '--volumes', '--remove-orphans']);
        }
        else if (left.box) {
            await containers_remove(app, remote, app.service_by_name[name], null);
        }
        for (const thing of own.filter(v => v.kind === 'volume')) {
            await docker_or_throw(app, remote, ['volume', 'rm', '--force', thing.volume]);
        }
        const paths = own.filter(v => v.kind !== 'volume').map(v => v.path);
        for (const full of paths.filter(v => (paths.some(vv => (vv !== v) && v.startsWith(`${vv}/`)) === false))) {
            await path_remove(app, remote, full, left.box);
        }
        log_event(app, 'service_left_deleted', {service: name, remote: machine, paths: own.map(v => v.path || v.volume)});
        service_move_left.put_away(app, name, machine);
    },
    put_away: function (app, name, machine) {
        const moves = service_moves(app);
        const rest = (moves.left[name] || []).filter(v => v.machine !== machine);
        delete moves.left[name];
        if (rest.length > 0) {
            moves.left[name] = rest;
        }

        // That it moved is said with what it left; with nothing left there is no more to say
        else if ((moves.ended[name] !== undefined) && moves.ended[name].ok) {
            delete moves.ended[name];
        }
        service_moves.write(app);
    },
};

// Whether its files are its containers' to own, and docker's to delete as root
function is_boxed(service)
{
    return (service.type === 'docker') || ((service.image !== null) && (service.user !== null));
}

async function path_remove(app, remote, full, box)
{
    if (box) {
        await remote_call(app, remote, 'box', {action: 'remove', source: full}, REMOVE_TIMEOUT_MS);
        return;
    }
    await remote_disk(app, remote).remove(full).catch(function (error) {
        if (/ENOENT/.test(error.message) === false) {
            throw error;
        }
    });
}

// Its containers on a machine it is on no more, taken away: those of its folder there, by compose
async function containers_remove(app, remote, service, folder)
{
    if (service_compose_folder(service) !== null) {
        await docker_shell(app, remote, ['compose', '--project-directory', folder, 'down', '--volumes', '--remove-orphans']);
    }
    else if ((service.type === 'docker') || (service.image !== null)) {
        await docker_shell(app, remote, ['rm', '--force'].concat(names_of(service)));
    }
}

// They stay, stopped, with whatever they wrote inside themselves; docker starts them again by itself
// no more, at a restart of that machine say, beside the ones that run now
async function containers_rest(app, remote, service, compose)
{
    if ((service.type !== 'docker') && (service.image === null)) {
        return;
    }
    let names = names_of(service);
    if (compose !== null) {
        const answer = await docker_shell(app, remote, docker_folder_argv({cwd: compose}, ['ps', '--all', '--quiet']));
        names = answer.stdout.split('\n').filter(v => v !== '');
    }
    if (names.length > 0) {
        await docker_or_throw(app, remote, ['update', '--restart', 'no'].concat(names));
    }
}

function names_of(service)
{
    return service.state.instances.map(v => docker_container_name(service, v.slot));
}

// What its starts put there for it alone: its secrets, and the environment of its last start
async function secrets_remove(app, remote, name)
{
    const dir = remote.state.resources.dir;
    for (const file of [path.posix.join(dir, 'secrets', `${name}.tsv`), path.posix.join(dir, 'programs', `${name}.1.start`)]) {
        await path_remove(app, remote, file, false);
    }
}

async function docker_or_throw(app, remote, argv)
{
    const answer = await docker_shell(app, remote, argv);
    if (answer.ok === false) {
        throw new Error(`docker on ${remote.name}: ${reason_from_answer(answer)}`);
    }
}

// Tidying up after a move that went well: what of it fails is a line in the log, and no reason to
// call the move failed
async function quietly(app, move, work)
{
    try {
        await work();
    }
    catch (error) {
        log_event(app, 'service_move_tidy_error', {service: move.service, reason: error.message});
    }
}

module.exports = service_move_left;
