const token_use_is_change = require('./token_use_is_change');
const token_use_outcome = require('./token_use_outcome');
const token_use_said = require('./token_use_said');

// What a line of the history may say of a use (token_use_begin): what it does not say is null
const FIELDS = ['id', 'at', 'method', 'upgrade', 'path', 'right', 'remote', 'asked', 'status', 'error', 'cut', 'ms', 'in', 'out', 'from', 'agent', 'group', 'open', 'recorded', 'not_recorded', 'terminal', 'typed'];

// A use of a token as the page shows it: what its line says, what it did in words, {did, what}
// (token_use_said), whether that may have changed something, change (token_use_is_change), and
// how it went, outcome (token_use_outcome). One still open is told as it is now, by the request
// itself; one whose end was never written, and which no request is making any more, went down
// with serviceman.
function token_use_view(app, use)
{
    const line = (use.open === true) ? open_now(app, use) : use;
    const known = Object.fromEntries(FIELDS.map(v => [v, (line[v] === undefined) ? null : line[v]]));
    return Object.assign(known, token_use_said(line), {change: token_use_is_change(line), outcome: token_use_outcome(line)});
}

function open_now(app, use)
{
    const item = Array.from(app.control_token_live).find(v => (v.live.use.id === use.id));
    return (item === undefined) ? Object.assign({}, use, {open: null, cut: 'serviceman went down before it ended'}) : item.live.now();
}

module.exports = token_use_view;
