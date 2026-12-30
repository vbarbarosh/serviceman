const agent_couch_answer = require('./agent_couch_answer');
const agent_door_proxy = require('./agent_door_proxy');
const agent_door_rule = require('./agent_door_rule');
const agent_door_upgrade = require('./agent_door_upgrade');
const agent_doors_state = require('./agent_doors_state');
const agent_http_error = require('./agent_http_error');
const agent_say = require('./agent_say');
const agent_service_target = require('./agent_service_target');
const agent_wall_ask = require('./agent_wall_ask');
const http = require('http');
const log_uid = require('../../helpers/log_uid');

// Where the waiting page of a start asks how that stands, on every name (handle_request)
const RESERVED_PREFIX = '/__serviceman__/';

// One request through this machine's door, routed here: the name's rule, the wall in front of
// it asked first, and the service behind it reached straight — on this machine, or through the
// agent of the machine it runs on. Only a wall that was reached and said yes lets a request
// through; a wall that cannot be asked is a closed door.
//
// Whatever the table cannot route — a name it was not given, a service this machine cannot
// reach — is handed to serviceman over the link, as the door did before it had a table, and
// serviceman answers it by its own rules.
async function agent_door_answer(options, relay, req, res)
{
    const group = log_uid();
    const time0 = Date.now();
    const host = host_of(req);
    agent_say(group, 'group_spawn', undefined);
    agent_say(group, 'door_request_begin', {method: req.method, host, path: path_of(req.url)});
    res.once('close', function () {
        agent_say(group, 'door_request_end', {status: res.writableEnded ? res.statusCode : 'cut_off', took: `${((Date.now() - time0)/1000).toFixed(3)}s`});
    });
    mark(req);
    const routed = await route(options, req, host, group);
    if (routed.answer !== undefined) {
        answer_now(res, routed.answer, group);
        return;
    }
    if (routed.couch !== undefined) {
        await agent_couch_answer(req, res, routed.couch, routed.user, group);
        return;
    }
    if (routed.target === null) {
        await relay_to_serviceman(relay, req, res, routed.why, group);
        return;
    }
    if (routed.target.peer === undefined) {
        agent_doors_state.seen[routed.service] = Date.now();
    }
    const reached = await agent_door_proxy(req, res, routed.target, routed.extra);
    if (reached === false) {
        agent_service_target.forget([routed.service]);
    }
}

// The same for a connection that asks to become a websocket: routed the same way, then carried
// on as bytes
agent_door_answer.upgrade = async function (options, relay, req, socket, head) {
    const group = log_uid();
    const host = host_of(req);
    agent_say(group, 'group_spawn', undefined);
    agent_say(group, 'door_upgrade_begin', {host, path: path_of(req.url)});
    mark(req);
    const routed = await route(options, req, host, group);
    if (routed.answer !== undefined) {
        if (routed.answer.why !== undefined) {
            agent_say(group, 'door_request_refused', {status: routed.answer.status, why: routed.answer.why});
        }
        socket.end(`HTTP/1.1 ${routed.answer.status} ${http.STATUS_CODES[routed.answer.status]}\r\nconnection: close\r\ncontent-length: 0\r\n\r\n`);
        return;
    }
    // A store for each user answers plain requests, never a websocket
    if (routed.couch !== undefined) {
        agent_say(group, 'door_request_refused', {status: 404, why: 'a store for each user is not a websocket'});
        socket.end('HTTP/1.1 404 Not Found\r\nconnection: close\r\ncontent-length: 0\r\n\r\n');
        return;
    }
    if (routed.target === null) {
        if (agent_doors_state.link === null) {
            agent_say(group, 'door_request_refused', {status: 503, why: why_away(routed.why)});
            socket.end('HTTP/1.1 503 Service Unavailable\r\nconnection: close\r\ncontent-length: 0\r\n\r\n');
            return;
        }
        agent_door_upgrade(req, socket, head, {socket: relay}, {});
        return;
    }
    agent_door_upgrade(req, socket, head, routed.target, routed.extra);
};

// Where this request goes: {target, extra, service}, {target: null, why} for serviceman to decide,
// {answer} for one this door gives itself, or {couch, user} for the store of the user the wall
// named, when the name's rule carries a CouchDB of this machine (agent_couch_answer)
async function route(options, req, host, group)
{
    // Whatever a visitor claims to be is not taken from them: only the wall says who they are
    claim_drop(req);
    const table = agent_doors_state.table;
    const rule = agent_door_rule(table, host);
    if (rule === null) {
        return {target: null, why: 'not in this machine’s table'};
    }
    if (rule.off) {
        return {answer: {status: 404, why: `${host} is switched off`}};
    }
    // "*" is the service whose own address the name is: serviceman knows which, and asks the
    // wall itself, so the visitor's sign-in is asked once. So is how a start of serviceman's stands,
    // which the service itself, listening by then, knows nothing of
    if ((rule.service === '*') || req.url.startsWith(RESERVED_PREFIX)) {
        return {target: null, why: 'serviceman’s to answer'};
    }
    const own = (rule.wall !== null) && agent_wall_ask.own(req.url);
    const name = own ? rule.wall : rule.service;
    if ((rule.wall !== null) && (own === false)) {
        const wall = await agent_service_target(table, rule.wall, options);
        if (wall === null) {
            return {target: null, why: `${rule.wall} is serviceman’s to start`};
        }
        const said = await agent_wall_ask(wall, req, host, peer_headers(wall));
        if (said.said === 'unreachable') {
            agent_service_target.forget([rule.wall]);
            return {answer: {status: 502, why: `${rule.wall} cannot be asked, so nothing behind it is served`}};
        }
        if (said.said === 'no') {
            agent_say(group, 'door_wall_refused', {wall: rule.wall, host, path: path_of(req.url)});
            return {answer: {status: 302, location: agent_wall_ask.sign_in(req)}};
        }
        req.headers['x-auth-user'] = said.user;
    }
    // Only behind a wall that said who it is: serviceman names a CouchDB in no other rule
    if ((rule.couch !== undefined) && (rule.couch !== null) && (own === false) && agent_couch_answer.asks(req.url)) {
        if (rule.wall === null) {
            return {answer: {status: 404, why: `${host} has a store for each user and no wall to say who the user is`}};
        }
        return {couch: rule.couch, user: req.headers['x-auth-user']};
    }
    const target = await agent_service_target(table, name, options);
    if (target === null) {
        return {target: null, why: `${name} is serviceman’s to start`};
    }
    return {target, extra: peer_headers(target), service: name};
}

// The visitor's own word on who they are, taken out before the request is routed, the wall is
// asked or a header is copied to a service. A stack behind may read `_` and `-` as one (CGI,
// WSGI and PHP do), so x_auth_user goes as x-auth-user does; sent twice or as a list, it is
// one name here and goes whole.
function claim_drop(req)
{
    for (const name of Object.keys(req.headers)) {
        if (name.replace(/_/g, '-') === 'x-auth-user') {
            delete req.headers[name];
        }
    }
}

// Everything a door carries came from outside: a service that lets more in at home (a pairing,
// a first sign-in) reads it here. Set over whatever the visitor sent, x_serviceman_relay as
// x-serviceman-relay for the stacks that read them as one, so nobody takes it off.
function mark(req)
{
    for (const name of Object.keys(req.headers)) {
        if (name.replace(/_/g, '-') === 'x-serviceman-relay') {
            delete req.headers[name];
        }
    }
    req.headers['x-serviceman-relay'] = '1';
}

// What a peer is asked with: its token and the service meant, which the peer finds on its own
// machine
function peer_headers(target)
{
    if (target.peer === undefined) {
        return {};
    }
    return {'x-serviceman-peer': target.peer.token, 'x-serviceman-service': target.peer.service};
}

// Handed to serviceman as it was: over the link, which it reads as this machine's door
async function relay_to_serviceman(relay, req, res, why, group)
{
    if (agent_doors_state.link === null) {
        answer_now(res, {status: 503, why: why_away(why)}, group);
        return;
    }
    await agent_door_proxy(req, res, {socket: relay}, {});
}

function why_away(why)
{
    return `${why}, and serviceman is not connected`;
}

// What this door answers itself: a redirect to sign in, or a standard error with its reason in
// this machine's log
function answer_now(res, answer, group)
{
    if (answer.location !== undefined) {
        res.writeHead(answer.status, {location: answer.location, 'cache-control': 'no-store'});
        res.end();
        return;
    }
    agent_say(group, 'door_request_refused', {status: answer.status, why: answer.why});
    agent_http_error(res, answer.status);
}

function host_of(req)
{
    return String(req.headers.host || '').toLowerCase().split(':')[0];
}

function path_of(url)
{
    const mark = url.indexOf('?');
    return (mark === -1) ? url : url.slice(0, mark);
}

module.exports = agent_door_answer;
