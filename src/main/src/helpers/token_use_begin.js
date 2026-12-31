const client_address = require('../client_address');
const log_scope = require('./log_scope');
const token_use_add = require('./token_use_add');
const token_use_id = require('./token_use_id');
const token_use_is_change = require('./token_use_is_change');
const token_use_outcome = require('./token_use_outcome');
const token_use_path = require('./token_use_path');
const token_uses_count = require('./token_uses_count');

// What stays open longer than this is written as it opens too
const OPEN_AFTER_MS = 1000;
const AGENT_MAX = 300;

// A use of a token, from when it is asked until it is over, as the token's history has it
// (docs/deploy.md): one line when it ends. What stays open, a shell, a folder watched, a big
// file, has one as it opens too: it is there to be seen while it lasts, and is not lost should
// serviceman go down meanwhile.
//
//     token   the token it is made with
//     req     the request, or the handshake of a shell
//     about   {right, more, how}: what it was let in with or asked for, as control_route_right
//             says it, null for a door no token has; what else is known of it from the start,
//             `refused` true for one turned away; how() how it goes by now, {status, in, out, …}
//
// Answers {use, now, finish}. `use` is the line: whoever cuts it short says why in its `cut`
// (control_token_sweep). now() is the line of one still open; finish() ends it, once.
function token_use_begin(app, token, req, about)
{
    let is_over = false;

    const time0 = Date.now();
    const group = log_scope.getStore();
    const {how, more, right} = about;
    const use = {
        id: token_use_id(time0),
        at: new Date(time0).toISOString(),
        method: req.method,
        upgrade: null,
        path: token_use_path(req.url, (right !== null)),
        right: (right === null) ? null : right_held(token, right),
        remote: (right === null) ? null : right.remote,
        asked: null,
        refused: null,
        status: null,
        error: null,
        cut: null,
        // When the recording of a terminal joined began, and why some of it could not be written
        // (terminal_record_begin)
        recorded: null,
        not_recorded: null,
        ms: null,
        in: null,
        out: null,
        // A socket file has no address on the other end: whoever opened it is on this machine
        from: (client_address(req) === '') ? 'this machine' : client_address(req),
        agent: (req.headers['user-agent'] === undefined) ? null : req.headers['user-agent'].slice(0, AGENT_MAX),
        group: (group === undefined) ? null : group.uid,
    };
    Object.assign(use, more);
    token_uses_count(app, token.id, use, {uses: 1, changes: token_use_is_change(use) ? 1 : 0});
    const timer = setTimeout(function () {
        token_use_add(app, token.id, now());
    }, OPEN_AFTER_MS);
    timer.unref();
    return {use, now, finish};

    function now() {
        return Object.assign({}, use, how(), {ms: Date.now() - time0, open: true});
    }

    function finish() {
        if (is_over) {
            return;
        }
        is_over = true;
        clearTimeout(timer);
        Object.assign(use, how(), {ms: Date.now() - time0});
        const outcome = token_use_outcome(use);
        token_uses_count(app, token.id, use, {refused: (outcome === 'refused') ? 1 : 0, failed: (outcome === 'failed') ? 1 : 0, in: use.in, out: use.out});
        token_use_add(app, token.id, use);
    }
}

// What it is let in with: the right its door is named for, or the one of a fence where the token
// has no other
function right_held(token, right)
{
    const fenced = token.rights.includes(right.fenced) && (token.rights.includes(right.right) === false);
    return fenced ? right.fenced : right.right;
}

module.exports = token_use_begin;
