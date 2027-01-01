const body_fields = require('../body_fields');
const log_event = require('../helpers/log_event');
const send_json = require('../helpers/send_json');
const service_move = require('../helpers/service_move');
const service_move_left = require('../helpers/service_move_left');
const service_move_plan = require('../helpers/service_move_plan');
const service_move_view = require('../helpers/service_move_view');
const service_moves = require('../helpers/service_moves');

const BODY_LIMIT_BYTES = 64*1024;

// GET /api/v1/services/<name>/move?to=vps1&folder=/srv/notes&use=/srv/photos
// What the move would do (service_move_plan), nothing done
// POST /api/v1/services/<name>/move {"to": "vps1", "folder": "/srv/notes", "use": ["/srv/photos"]}
// Begins it (service_move), answered at once with where it stands; 409 with `stops` while anything
// stands in its way
// DELETE /api/v1/services/<name>/move
// Ends one under way, which goes back; or puts away the word of how the last one ended
// POST /api/v1/services/<name>/move/left {"machine": "laptop", "delete": true}
// What it left on a machine it runs on no more: deleted there, or with `delete` false left there and
// said no more
//
//     tail   '' or '/left'
async function service_move_route(app, req, res, url, name, tail)
{
    const service = app.service_by_name[name];
    if (service === undefined) {
        send_json(res, 404, {error: `No service named ${name}`});
        return;
    }
    try {
        const value = await answer_of(app, req, url, service, tail);
        if (value === null) {
            send_json(res, 405, {error: 'a move is looked at with GET, begun with POST and ended with DELETE'});
            return;
        }
        send_json(res, 200, value);
    }
    catch (error) {
        log_event(app, 'control_error', {service: name, reason: error.message});
        send_json(res, (error.status === undefined) ? 502 : error.status, Object.assign({error: error.message}, (error.stops === undefined) ? {} : {stops: error.stops}));
    }
}

async function answer_of(app, req, url, service, tail)
{
    if ((tail === '/left') && (req.method === 'POST')) {
        const body = await body_fields(req, BODY_LIMIT_BYTES);
        if (body.delete === true) {
            await service_move_left.remove(app, service.name, String(body.machine));
        }
        else {
            service_move_left.put_away(app, service.name, String(body.machine));
        }
        return service_move_view(app, service.name);
    }
    if (tail !== '') {
        return null;
    }
    if (req.method === 'GET') {
        const query = url.searchParams;
        return await service_move_plan(app, service, {to: query.get('to') || '', folder: query.get('folder') || undefined, use: query.getAll('use')});
    }
    if (req.method === 'POST') {
        const body = await body_fields(req, BODY_LIMIT_BYTES);
        await service_move(app, service, {to: String(body.to || ''), folder: body.folder, use: body.use});
        return service_move_view(app, service.name);
    }
    if (req.method === 'DELETE') {
        const moves = service_moves(app);
        if ((moves.going[service.name] === undefined) && (moves.ended[service.name] !== undefined)) {
            delete moves.ended[service.name];
            service_moves.write(app);
        }
        else {
            service_move.stop(app, service.name);
        }
        return service_move_view(app, service.name);
    }
    return null;
}

module.exports = service_move_route;
