const control_tokens_read = require('./control_tokens_read');
const control_tokens_write = require('./control_tokens_write');
const databases_read = require('./databases_read');
const databases_write = require('./databases_write');
const remote_claimed_mark = require('./remote_claimed_mark');
const remote_kind_of = require('./remote_kind_of');
const remote_linked_known = require('./remote_linked_known');
const remotes_claimed_read = require('./remotes_claimed_read');
const shared_read = require('./shared_read');
const shared_write = require('./shared_write');
const vulnerabilities_kept = require('./vulnerabilities_kept');

// What the state folder keeps under a remote's name, moved to its new one: what it is drawn
// as, when its CVEs were found and seen, the tokens that see it, the folders their apps left on
// it, the databases and the shared folders on it, how its link stood last, and that it joined
// already. A remote that takes the old name later finds none of it there. Nothing is moved in the
// config: a remote that is named elsewhere in it keeps its name until it no longer is.
//
//     before  the old name; after the new one
//
// Run once the config with the new name is found good.
function remote_rename_ties(app, before, after)
{
    // All read before the first is written: with one that does not read, nothing has moved
    const databases = databases_read(app);
    const shared = shared_read(app);
    const tokens = control_tokens_read(app);

    // Undefined for a remote from before that was kept: its agent has dialled in all the same
    const stood = remote_linked_known(app, before);

    // The items kept as on this remote, now under its new name; false when none is on it
    function items_move(items) {
        const found = items.filter(v => (v !== null) && (v.remote === before));
        for (const item of found) {
            item.remote = after;
        }
        return (found.length > 0);
    }

    // The names with its new one in the place of its old one, each once
    function names_move(names) {
        return Array.from(new Set(names.map(v => (v === before) ? after : v)));
    }

    remote_kind_of.set(app, after, remote_kind_of(app, before));
    remote_kind_of.set(app, before, 'server');
    remote_linked_known(app, after, (stood === undefined) ? 'up' : stood);
    remote_linked_known(app, before, null);
    vulnerabilities_kept.rename(app, before, after);
    if (remotes_claimed_read(app).has(before)) {
        remote_claimed_mark(app, after);
    }
    const has_left = items_move(tokens.flatMap(v => v.apps_left || []));
    if (has_left || tokens.some(v => v.remotes.includes(before))) {
        control_tokens_write(app, tokens.map(v => Object.assign({}, v, {remotes: names_move(v.remotes)})));
    }
    if (items_move(databases.servers)) {
        databases_write(app, databases);
    }

    // told as well: a remote whose last mount went while it was away is still to be told so
    if (items_move(shared.mounts.concat(shared.home)) || shared.told.includes(before)) {
        shared.told = names_move(shared.told);
        shared_write(app, shared);
    }
}

module.exports = remote_rename_ties;
