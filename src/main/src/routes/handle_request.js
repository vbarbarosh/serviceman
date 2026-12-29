const app_port_https = require('../helpers/app_port_https');
const app_port_route = require('../helpers/app_port_route');
const apps_page_of = require('../helpers/apps_page_of');
const client_address = require('../client_address');
const door_inbound = require('../helpers/door_inbound');
const error_detail = require('../error_detail');
const format_seconds = require('../../../helpers/format_seconds');
const fs_host_of = require('../helpers/fs_host_of');
const handle_control_request = require('./handle_control_request');
const is_held_off = require('../helpers/is_held_off');
const is_localhost_name = require('../helpers/is_localhost_name');
const localhost_name_allowed = require('../helpers/localhost_name_allowed');
const log_bind = require('../helpers/log_bind');
const log_event = require('../helpers/log_event');
const log_group_from = require('../helpers/log_group_from');
const log_within = require('../helpers/log_within');
const pool_acquire = require('../helpers/pool_acquire');
const pool_release = require('../helpers/pool_release');
const proxy_request = require('../proxy_request');
const render_apps_page = require('../helpers/render_apps_page');
const render_error_page = require('../helpers/render_error_page');
const render_waiting_page = require('../render_waiting_page');
const route_from_request = require('./route_from_request');
const send_json = require('../helpers/send_json');
const serve_static_file = require('../helpers/serve_static_file');
const service_ensure_running = require('../helpers/service_ensure_running');
const service_files_folder = require('../helpers/service_files_folder');
const service_now = require('../helpers/service_now');
const service_phase = require('../helpers/service_phase');
const service_redir = require('../service_redir');
const socket_pending = require('../helpers/socket_pending');
const tailnet_ip_read = require('../helpers/tailnet_ip_read');
const tailnet_name_read = require('../helpers/tailnet_name_read');
const timers = require('timers/promises');
const url_logged = require('../helpers/url_logged');
const wall_ask = require('../helpers/wall_ask');
const wall_route = require('../helpers/wall_route');
const wants_html = require('../wants_html');

const RESERVED_PREFIX = '/__serviceman__/';
// Where the waiting page of a service asks how its start stands, under the path it answers on
const SERVICE_STATUS = `${RESERVED_PREFIX}status.json`;
// And the waiting page of a wall: an address of its own, since the service's is behind the wall
const WALL_STATUS = `${RESERVED_PREFIX}wall.json`;
const NO_REFERER = '';
const QUICK_START_MS = 2500;

// The page that asked for this one, and nothing when a visitor came on their own. A browser
// opens several connections at once, so the connection cannot say which page a script or an
// image belongs to; the referer can, and it is written with its query values dropped, like
// every other address in this file.
function referer_logged(req)
{
    const text = req.headers.referer;
    if ((typeof text !== 'string') || (text === '')) {
        return NO_REFERER;
    }
    return url_logged(text);
}

// One request: find the service by hostname, wake it if it sleeps, hand the answer back.
// Everything it causes is written under its own group, so the line that explains a slow page
// sits under the line that asked for it.
function handle_request(app, req, res)
{
    const host = String(req.headers.host || '').toLowerCase().split(':')[0];
    // One that came in on an app's own port is that app's, whatever name it carries
    const own = app_port_route(app, req, host, pathname_of(req));
    if (own !== null) {
        return answer_grouped(app, req, res, host, own);
    }
    // A request that came in through a machine's door is answered by the service that machine's
    // door was told to answer this name with, behind its wall, and by nothing else: the
    // control page never among it (door_inbound, which reads a websocket handshake the same way)
    const door = door_inbound(app, req, host, pathname_of(req));
    if ((door !== null) && (door.service === null) && (door.home !== true)) {
        // A name that is switched off says so, because the answer is the same 404 either
        // way and the difference is the whole of what somebody is looking for
        const off = door.off ? {off: true} : {};
        // Async because what answers a request is a promise here, always: the caller
        // hangs its own error handling off the one it gets back
        return log_group_from(req.socket.log_group, async function () {
            log_event(app, 'inbound_refused', Object.assign({remote: req.socket.tunnel_from, host}, off));
            // The visitor learns nothing of which machine this is or why: the log has that
            res.writeHead(404, {'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store'});
            res.end('404 Not Found\n');
        });
    }
    // The control page, and a machine's files under it — phone.fs.<control host> — are the
    // control's to answer on this door as well; the control decides who may have them
    if ((door === null) && (app.config.control.host !== null) && ((host === app.config.control.host) || (fs_host_of(app, req) !== null))) {
        return handle_control_request(app, req, res);
    }
    // A name under .localhost is this computer's own: asked from anywhere else it was typed by
    // hand, and it is no name here, said as any name serviceman does not know is. Through a
    // machine's door it is that machine's own, a board's on its loopback, and its rule has said
    // what answers it.
    if ((door === null) && is_localhost_name(host) && (localhost_name_allowed(app, req) === false)) {
        return log_group_from(req.socket.log_group, async function () {
            log_event(app, 'localhost_refused', {host, ip: client_address(req)});
            render_error_page(res, 404, 'No service answers on this address', `${host}${pathname_of(req)}`);
        });
    }
    return answer_grouped(app, req, res, host, door);
}

// A request a service may answer, under its own group: `found` is {route, wall} as its door
// gave them, a machine's or an app's own port, or null for one the name routes
function answer_grouped(app, req, res, host, found)
{
    // A load test's key is serviceman's alone: no service sees it
    delete req.headers[localhost_name_allowed.header];
    socket_pending(req.socket, res);
    // The waiting page asks this every couple of seconds for as long as somebody waits. It is
    // the page's own machinery, not a visit: it gets no group and no lines, because a log
    // three quarters made of polls is a log nobody can read.
    if (url_quiet(req.url)) {
        return log_within(req.socket.log_group, () => request_answer(app, req, res, host, true, found));
    }
    return log_group_from(req.socket.log_group, () => request_answer(app, req, res, host, false, found));
}

// Requests serviceman makes to itself from a page it wrote
function url_quiet(url)
{
    const mark = url.indexOf('?');
    return ((mark === -1) ? url : url.slice(0, mark)).includes(RESERVED_PREFIX);
}

// The path alone, for the questions asked before a request is answered at all
function pathname_of(req)
{
    const mark = req.url.indexOf('?');
    return (mark === -1) ? req.url : req.url.slice(0, mark);
}

// `door` is what a machine's door said of this request (door_inbound), where it came in
// through one, or what an app's own port said (app_port_route), or null: its route — a service
// answers there because a door says so, not because it publishes the name; a door's rule of
// "*" gives the route of the service that does — and its wall, the service that has to say yes
// before it is answered. At this host's own door the name routes it, behind the wall its
// service stands behind (wall_route).
async function request_answer(app, req, res, host, quiet, door)
{
    const time0 = Date.now();
    let answered_by = null;
    const who = {from: referer_logged(req), host, ip: client_address(req)};
    if (quiet === false) {
        log_event(app, 'request_begin', `${req.method} ${url_logged(req.url)} ${JSON.stringify(who)}`);
        res.once('close', log_bind(function () {
            // An http status already says what happened, so the line is neither an ok nor an
            // error. The copy that answered is on the end, because for a pool it is the only
            // place that says which one it was.
            const outcome = res.writableEnded ? res.statusCode : 'cut_off';
            const by = (answered_by === null) ? '' : ` ${answered_by}`;
            log_event(app, 'request_end', `${outcome} ${format_seconds(Date.now() - time0)}${by}`);
        }));
    }
    // A browser's visit to an app's own port over http, where the port answers https too
    const secure = app_port_https(app, req, host);
    if (secure !== null) {
        res.writeHead(307, {location: secure, 'cache-control': 'no-store'});
        res.end();
        return;
    }
    const mark = req.url.indexOf('?');
    const pathname = (mark === -1) ? req.url : req.url.slice(0, mark);
    const query = (mark === -1) ? '' : req.url.slice(mark);
    // An address serviceman keeps for a service, on any hostname it answers on
    if (pathname.startsWith(service_redir.prefix)) {
        answered_by = redir_answer(app, req, res, pathname, query);
        return;
    }

    // A wall the service stands behind is asked whichever way it is reached
    let found = (door === null) ? wall_route(app, host, pathname, route_from_request(app, host, pathname), null) : door;
    // A page of apps, at a name no service has: the apps domain itself, apps.localhost on this
    // computer, serviceman's own tailnet name on the tailnet. Through a machine's door only the
    // domain is one: serviceman's own name or address on the tailnet is no name of that door's.
    // On an app's own port nothing but the app answers, an app gone since included.
    const page_name = ((found.route === null) && (req.socket.app_port === undefined)) ? apps_page_of(app, host, {name: tailnet_name_read.known(), ip: tailnet_ip_read.known()}) : null;
    // A board published on the machine it came through is one there, at the board's own name
    const board_page = ((door !== null) && (door.board !== undefined)) ? {way: 'board', domain: null, board: door.board} : null;
    const page = (board_page !== null) ? board_page : (((page_name !== null) && ((door === null) || (page_name.way === 'domain'))) ? page_name : null);

    // Behind the wall of every app, its sign-in on the page's own names; a door has asked its own
    if ((page !== null) && (door === null)) {
        found = wall_route.apps_page(app, pathname);
    }
    const route = found.route;
    const wall = found.wall;
    // Nothing of the service is touched — not woken, not asked, not even named in the log —
    // until the wall has said this visitor may pass. A wall that is not up is woken as any
    // service is: a slow start shows its waiting page, and one that fails says so at once,
    // never a request held for the whole start and then a 500. The page asks how the wall
    // stands at an address of its own, answered to anyone, up or not: once the wall is up, the
    // service's own would send a stranger to sign in, and tell one signed in of a service asleep.
    if (wall !== null) {
        const wall_status = `${(route === null) ? '' : route.path}${WALL_STATUS}`;
        if (pathname === wall_status) {
            answered_by = wall.name;
            send_json(res, 200, status_of(app, req, wall));
            return;
        }
        if (service_phase(wall) !== 'running') {
            answered_by = wall.name;
            if (await wake_or_answer(app, wall, req, res, wall_status) === false) {
                return;
            }
        }
        const said = await wall_ask(app, wall, req, host);
        if (said.ok === false) {
            log_event(app, 'wall_refused', {wall: wall.name, host, path: url_logged(pathname)});
            res.writeHead(302, {location: wall_ask.sign_in(req), 'cache-control': 'no-store'});
            res.end();
            answered_by = wall.name;
            return;
        }
        // Who the wall let through, for the service to read. Whatever the visitor claimed under
        // that name is gone: this one is the wall's word.
        req.headers['x-auth-user'] = said.user;
    }
    if ((page !== null) && (route === null) && (pathname === '/')) {
        answered_by = 'apps';
        res.writeHead(200, {'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'content-security-policy': 'frame-ancestors \'none\''});
        res.end((req.method === 'HEAD') ? undefined : render_apps_page(app, page, req.headers.host));
        return;
    }
    if (route === null) {
        render_error_page(res, 404, 'No service answers on this address', `${host || 'the request carries no Host header'}${pathname}`);
        return;
    }
    const service = route.service;
    answered_by = service.name;
    const remainder = pathname.slice(route.path.length);
    if ((remainder || '/').startsWith(RESERVED_PREFIX)) {
        // The waiting page polls this from a visitor's browser (status_of)
        send_json(res, 200, status_of(app, req, service));
        return;
    }
    service.state.requests++;
    if (service.type === 'files') {
        // A folder of files, read the moment it is asked for: nothing to wake, nothing to pass
        // on. Its files are at the root of its folder, so a path it shares a name on comes off.
        for (const instance of service.state.instances) {
            instance.last_activity_at = Date.now();
        }
        await serve_static_file(app, {name: service.name, root: service_files_folder(app, service), one_page: true}, {url: (remainder || '/') + query, method: req.method, headers: req.headers}, res, route.path);
        return;
    }
    if (service.strip_prefix) {
        req.url = (remainder || '/') + query;
    }
    if (service_phase(service) !== 'running') {
        const woke = await wake_or_answer(app, service, req, res, `${route.path}${SERVICE_STATUS}`);
        if (woke === false) {
            return;
        }
    }

    // Another definition may stand in its place by now: it moved to another machine meanwhile
    const awake = service_now(app, service);
    if (awake.redirect !== null) {
        // Woken, and the visitor finishes on the address the service knows itself by. This one
        // is the door: never cached, or a browser would stop knocking and find nobody up.
        res.writeHead(302, {location: `${awake.redirect}${req.url}`, 'cache-control': 'no-store'});
        res.end();
        return;
    }
    // The clock of request_timeout starts on an awake service; a cold start is start_timeout's business
    const deadline = (awake.policy.request_timeout_ms === null) ? null : Date.now() + awake.policy.request_timeout_ms;
    let instance;
    try {
        instance = await pool_acquire(app, awake, deadline, res);
    }
    catch (error) {
        render_error_page(res, error.status || 502, 'The service did not answer in time', error_detail(app, req, error.message), {retry: wants_html(req)});
        return;
    }
    if (instance === null) {
        // The visitor left while the service was starting, or in the line: nothing is asked of
        // the service for nobody, and `request_end` has said cut_off already
        return;
    }
    if (res.destroyed) {
        // They left as the place was given. The close below is what gives a place back, and a
        // response that has closed does not close again: the place goes back here, or never.
        pool_release(app, awake, instance);
        return;
    }
    answered_by = `${awake.name}#${instance.slot}`;
    res.once('close', function () {
        pool_release(app, awake, instance);
    });
    await proxy_request(app, awake, instance, req, res, deadline);
}

// `/redir/<uid>/whatever?…` — the visitor is sent to that service's own address with the rest
// of the path and the query, and nothing of what they were carrying is touched.
function redir_answer(app, req, res, pathname, query)
{
    const asked = pathname.slice(service_redir.prefix.length);
    const uid = asked.split('/')[0];
    const service = app.services.find(v => service_redir(v) === `${service_redir.prefix}${uid}`);
    if ((service === undefined) || (service.hosts.length === 0)) {
        render_error_page(res, 404, 'Nothing is kept at this address', pathname);
        return null;
    }
    const rest = asked.slice(uid.length);
    res.writeHead(302, {location: `http://${service.hosts[0].split('/')[0]}${port_asked(req)}${(rest === '') ? '/' : rest}${query}`, 'cache-control': 'no-store'});
    res.end();
    return service.name;
}

// The port this request came in on, as the visitor would write it
function port_asked(req)
{
    const asked = String(req.headers.host || '');
    const at = asked.lastIndexOf(':');
    const named = ((at === -1) || (asked.indexOf(']') > at)) ? '' : asked.slice(at + 1);
    const port = (named === '') ? String(req.socket.localPort || '') : named;
    return ((port === '80') || (port === '')) ? '' : `:${port}`;
}

// How a starting service stands, for its waiting page: whether it is up, and nothing else about
// it; a reason and what the program printed go to a visitor as they go on the page, through
// error_detail and said_of, that is not at all
function status_of(app, req, service)
{
    return {
        phase: service_phase(service),
        doing: service.state.doing,
        progress: service.state.progress,
        progress_text: service.state.progress_text,
        error: (service.state.last_error === null) ? null : error_detail(app, req, service.state.last_error),
        said: said_of(app, req, service),
    };
}

// What the machine said while it was starting, for whoever is trusted with the reason itself
function said_of(app, req, service)
{
    return (error_detail(app, req, null) === null) ? service.state.said : [];
}

// A cold service: fast starts stay invisible, slow ones show the waiting page to a browser,
// which asks `status` how the start stands. One that is off until its Start is pressed says so.
async function wake_or_answer(app, service, req, res, status)
{
    if (is_held_off(app, service)) {
        render_error_page(res, 503, `${service.title} is stopped`, 'It was stopped by hand, and stays so until Start is pressed on its page in serviceman.', {retry: wants_html(req)});
        return false;
    }
    const ready = service_ensure_running(app, service);
    const outcome = await Promise.race([promise_outcome(ready), timers.setTimeout(QUICK_START_MS, 'slow', {ref: false})]);
    if (outcome === 'failed') {
        render_error_page(res, 502, `${service.title} did not start`, error_detail(app, req, service.state.last_error), {retry: wants_html(req), said: said_of(app, req, service)});
        return false;
    }
    if (outcome === 'ready') {
        return true;
    }
    if (wants_html(req)) {
        log_event(app, 'request_wait', {service: service.name, after: format_seconds(QUICK_START_MS)});
        render_waiting_page(app, service, res, status);
        return false;
    }
    if (await promise_outcome(ready) === 'failed') {
        render_error_page(res, 502, `${service.title} did not start`, error_detail(app, req, service.state.last_error), {retry: wants_html(req), said: said_of(app, req, service)});
        return false;
    }
    return true;
}

function promise_outcome(promise)
{
    function ready() {
        return 'ready';
    }
    function failed() {
        return 'failed';
    }
    return promise.then(ready, failed);
}

module.exports = handle_request;
