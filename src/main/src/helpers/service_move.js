const app_apply_config = require('./app_apply_config');
const app_folder_setup = require('./app_folder_setup');
const config_file_save = require('./config_file_save');
const config_from_file = require('./config_from_file');
const config_locked = require('./config_locked');
const docker_shell = require('./docker_shell');
const format_seconds = require('../../../helpers/format_seconds');
const fs = require('fs');
const ignore = require('@vbarbarosh/node-helpers/src/ignore');
const image_pull = require('./image_pull');
const is_service_up = require('./is_service_up');
const log_event = require('./log_event');
const log_group = require('./log_group');
const log_words = require('../../../helpers/log_words');
const reason_from_answer = require('../../../helpers/reason_from_answer');
const service_app_folder = require('./service_app_folder');
const service_ensure_running = require('./service_ensure_running');
const service_hold = require('./service_hold');
const service_move_copy = require('./service_move_copy');
const service_move_entry = require('./service_move_entry');
const service_move_left = require('./service_move_left');
const service_move_plan = require('./service_move_plan');
const service_moves = require('./service_moves');
const service_phase = require('./service_phase');
const service_probe = require('./service_probe');
const service_stop = require('./service_stop');
const service_try_again = require('./service_try_again');
const services_held = require('./services_held');
const timers = require('timers/promises');

// How often a machine that is away is looked for
const WAIT_MS = 500;
// How many of the last lines of a start that failed there are kept for its page
const LINES_KEPT = 6;
// What a move says when a person ended it
const STOPPED = 'it was stopped by hand';
// What ends the wait for an image of a move under way, by service
const image_stops = new Map();

// Moves a service to another machine: its files, its config, and then itself. What it is about to do
// is worked out anew (service_move_plan), and nothing is touched while anything stands in the way.
//
//     images     what it runs is fetched there, the service up meanwhile
//     stopping   it is stopped, and nothing starts it until its files are there (service_hold)
//     copying    its folders and volumes, one after the other (service_move_copy)
//     setting    the config names the new machine, and an app folder's own setup runs there
//     starting   it is started there, and answers; one stopped by hand stays stopped
//
// What it had stays on the old machine, and the page says so until somebody deletes it there
// (service_move_left). A step that fails, or a person who stops the move, takes it back: the config
// as it was, what was copied removed, what stood there before put back, and the service started
// where it was if it was up. Each step is written down (service_moves), so a restart of serviceman
// goes on with the move from the step it was in (service_move.resume).
//
//     asked   as service_move_plan takes it
//
// Answers once it has begun; how it ends is in service_moves. Refused, it throws with a status, and
// `stops`, all that stands in the way.
async function service_move(app, service, asked)
{
    const moves = service_moves(app);
    if (moves.going[service.name] !== undefined) {
        throw failure(409, `${service.name} is on its way to ${moves.going[service.name].to} already`);
    }
    if (service.state.work !== null) {
        throw failure(409, `${service.name} is busy ${service.state.work}: move it when that is done`);
    }

    // Taken before a machine is asked anything: two asks at once are one move
    service.state.work = `moving to ${asked.to}`;
    let plan;
    try {
        plan = await service_move_plan(app, service, asked);
        if (plan.stops.length > 0) {
            throw Object.assign(failure(409, plan.stops[0]), {stops: plan.stops});
        }
    }
    catch (error) {
        service.state.work = null;
        throw error;
    }
    const {folder, things, paths, forwards, images, project} = plan;
    const move = {service: service.name, from: plan.from, to: plan.to, began_ms: Date.now(), step: 'images', step_at: Date.now(), said: '', stopped: false, up: is_service_up(service), folder, things, paths, forwards, images, project, bytes: plan.bytes, aside: [], before: null};
    moves.going[service.name] = move;
    delete moves.ended[service.name];
    service_moves.write(app);
    log_group(() => run(app, move));
}

// A move ended by a person: it goes back from wherever it is. Refused once it is on its way back.
service_move.stop = function (app, name) {
    const move = service_moves(app).going[name];
    if (move === undefined) {
        throw failure(404, `${name} is not on its way anywhere`);
    }
    if (move.step === 'back') {
        throw failure(409, `${name} is on its way back to ${move.from} already`);
    }
    move.stopped = true;
    service_move_copy.stop(app, name);
    if (image_stops.has(name)) {
        image_stops.get(name)();

        // It comes down there to its end all the same, and no page says so
        app.service_by_name[name].state.copy = null;
    }
    if (move.step === 'starting') {
        // Its start ends as stopped, and the move takes that for its reason
        service_stop(app, app.service_by_name[name], STOPPED).catch(() => null);
    }
};

// The moves a serviceman before this one was stopped in go on. Called before anything is started:
// a service on its way is held at once, and nothing starts it where its files are half gone.
service_move.resume = function (app) {
    for (const move of Object.values(service_moves(app).going)) {
        const service = app.service_by_name[move.service];
        if (service === undefined) {
            delete service_moves(app).going[move.service];
            service_moves.write(app);
            continue;
        }
        service.state.work = `moving to ${move.to}`;
        log_event(app, 'service_move_continued', {service: move.service, from: move.from, to: move.to, step: move.step});
        log_group(() => run(app, move));
    }
};

async function run(app, move)
{
    log_event(app, 'service_move_begin', {service: move.service, from: move.from, to: move.to, bytes: move.bytes});
    try {
        if (move.step === 'back') {
            throw new Error(move.reason);
        }
        if (is_there(app, move) === false) {
            await carry(app, move);
        }
        else if (move.step === 'setting') {
            // Its setup there was cut by the restart, and half of it done is not done
            await service_hold(app, app.service_by_name[move.service], `it moves to ${move.to}`, function () {
                return setup_there(app, move);
            });
        }
        await start_there(app, move);
        await service_move_left.keep(app, move);
        end(app, move, true, '');
    }
    catch (error) {
        // Why it did not start there is in what it said, and that goes with its definition there
        move.lines = (move.step === 'starting') ? app.service_by_name[move.service].state.said.slice(-LINES_KEPT) : (move.lines || []);
        await back(app, move, move.stopped ? STOPPED : error.message);
    }
}

// Whether the config names the new machine already
function is_there(app, move)
{
    return app.service_by_name[move.service].remotes[0] === move.to;
}

async function carry(app, move)
{
    const service = app.service_by_name[move.service];
    if (move.step === 'images') {
        await images_fetch(app, move, service);
        stopped_check(move);
        step_put(app, move, 'stopping');
    }
    await service_hold(app, service, `it moves to ${move.to}`, async function () {
        await stopped_for_sure(app, move, service);
        await service_move_left.aside(app, move);
        step_put(app, move, 'copying');
        await service_move_copy(app, move, service);
        stopped_check(move);
        step_put(app, move, 'setting');
        await config_there(app, move);
        await setup_there(app, move);
    });
}

// Set up there, or its config as it was before it is let go: a visitor who waited would start it there
async function setup_there(app, move)
{
    try {
        await machine_wait(app, move, move.to);
        await folder_setup(app, move);
    }
    catch (error) {
        await config_back(app, move);
        throw error;
    }
}

// What it runs, there before it is stopped here: a fat image is minutes of download, and one that
// cannot be had there, built on the old machine say, ends the move with nothing touched
async function images_fetch(app, move, service)
{
    const remote = app.remote_by_name[move.to];
    for (const image of move.images) {
        await image_or_stop(move, image_pull(app, remote, service, true, image));
        stopped_check(move);
        const found = await docker_shell(app, remote, ['image', 'inspect', image]);
        if (found.ok === false) {
            const pulled = await docker_shell(app, remote, ['pull', image]);
            throw new Error(`${move.to} cannot fetch the image ${image}: ${reason_from_answer(pulled)}`);
        }
        stopped_check(move);
    }
}

// Until the image is there, or until a person ends the move: a download of minutes is not waited for
async function image_or_stop(move, pulled)
{
    const stopped = new Promise(function (resolve) {
        image_stops.set(move.service, resolve);
    });
    try {
        await Promise.race([pulled, stopped]);
    }
    finally {
        image_stops.delete(move.service);
    }
}

// Nothing of it runs on the old machine: a serviceman that started again meanwhile knows nothing of
// what it left running there, and asks
async function stopped_for_sure(app, move, service)
{
    await machine_wait(app, move, move.from);
    await service_probe(app, service);
    if (service_phase(service) !== 'stopped') {
        await service_stop(app, service, `it moves to ${move.to}`);
    }
}

async function machine_wait(app, move, name)
{
    for (;;) {
        const remote = app.remote_by_name[name];
        if (remote === undefined) {
            throw new Error(`${name} is not in the config any more`);
        }
        if (remote.state.phase === 'online') {
            move.said = '';
            return;
        }
        stopped_check(move);
        move.said = `waiting for ${name}, which is not connected`;
        await timers.setTimeout(WAIT_MS);
    }
}

// The config with the service on its new machine, written and applied. What it said before is written
// down first: the way back needs it, a serviceman that was stopped right after too.
function config_there(app, move)
{
    return config_change(app, function (json) {
        const entry = json.services.find(v => v.name === move.service);
        move.before = JSON.parse(JSON.stringify({entry, forwards: (json.forwards || []).filter(v => v.service === move.service)}));
        service_moves.write(app);
        service_move_entry(json, move.service, move);
    });
}

// And as it was: its entry and the forwards that are part of it. What else was saved meanwhile stays.
async function config_back(app, move)
{
    if (is_there(app, move) === false) {
        return;
    }
    await config_change(app, function (json) {
        json.services[json.services.findIndex(v => v.name === move.service)] = move.before.entry;
        const added = move.forwards.map(v => v.label);
        const others = (json.forwards || []).filter(v => (v.service !== move.service) && (added.includes(v.label) === false));
        json.forwards = others.concat(move.before.forwards);
        if (json.forwards.length === 0) {
            delete json.forwards;
        }
    });
}

function config_change(app, change)
{
    return config_locked(app, async function () {
        const json = JSON.parse(await fs.promises.readFile(app.config.path, 'utf8'));
        change(json);
        const config = config_from_file(app, json);
        await config_file_save(app.config.path, `${JSON.stringify(json, null, 4)}\n`);
        await app_apply_config(app, config);
    });
}

// An app folder is set up on its new machine as a new version of it is: what bin/configure and
// bin/build made on the old one may not run on this one
async function folder_setup(app, move)
{
    const service = app.service_by_name[move.service];
    Object.assign(service.state, {work: `moving to ${move.to}`, doing: `moving to ${move.to}`, said: []});
    const folder = service_app_folder(service);
    if (folder !== null) {
        await app_folder_setup(app, app.remote_by_name[move.to], service, folder);
    }
    stopped_check(move);
}

async function start_there(app, move)
{
    const service = app.service_by_name[move.service];
    if (services_held(app).has(move.service)) {
        return;
    }
    step_put(app, move, 'starting');
    await machine_wait(app, move, move.to);
    service.state.doing = null;
    service_try_again(app, service);
    await service_ensure_running(app, service);
    stopped_check(move);
}

// Where it was, as it was. What cannot be undone on the new machine, the machine away, is kept as
// left there, to be deleted later.
async function back(app, move, reason)
{
    move.reason = reason;
    step_put(app, move, 'back');
    log_event(app, 'service_move_back', {service: move.service, from: move.from, to: move.to, reason});
    try {
        if (is_there(app, move)) {
            await service_hold(app, app.service_by_name[move.service], `its move to ${move.to} is given up`, function () {
                return config_back(app, move);
            });
        }
        await service_move_left.undo(app, move);
    }
    catch (error) {
        log_event(app, 'service_move_back_error', {service: move.service, reason: error.message});
        move.reason = `${reason}; and on the way back: ${error.message}`;
    }
    end(app, move, false, move.reason);
    const service = app.service_by_name[move.service];
    if (move.up && (services_held(app).has(move.service) === false)) {
        service_try_again(app, service);

        // instance_start writes why it failed
        service_ensure_running(app, service).catch(ignore);
    }
}

function end(app, move, ok, reason)
{
    const moves = service_moves(app);
    delete moves.going[move.service];
    moves.ended[move.service] = {ok, from: move.from, to: move.to, at: Date.now(), reason, lines: ok ? [] : move.lines};
    service_moves.write(app);
    fs.rmSync(service_moves.dir_of(app, move.service), {recursive: true, force: true});
    Object.assign(app.service_by_name[move.service].state, {work: null, doing: null});
    const words = log_words(Object.assign({service: move.service, from: move.from, to: move.to}, ok ? {} : {reason}));
    log_event(app, ok ? 'service_move_end_ok' : 'service_move_end_error', `${format_seconds(Date.now() - move.began_ms)} ${words}`);
}

function step_put(app, move, step)
{
    move.step = step;
    move.step_at = Date.now();
    move.said = '';
    service_moves.write(app);

    // For whoever waits for it on its address, and for its page
    app.service_by_name[move.service].state.doing = (step === 'back') ? `going back to ${move.from}` : `moving to ${move.to}`;
}

function stopped_check(move)
{
    if (move.stopped) {
        throw new Error(STOPPED);
    }
}

function failure(status, text)
{
    return Object.assign(new Error(text), {status});
}

module.exports = service_move;
