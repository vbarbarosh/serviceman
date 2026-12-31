// The fields of a service that are said was → now as they are written, in the order of its Settings
const FIELDS = [
    ['image', 'image'], ['cwd', 'folder'], ['port', 'port'], ['folder', 'folder'], ['network', 'network'], ['user', 'user'],
];

// The lines a program is set up, ended and removed with: too long to be said whole
const LINES = [['install', 'install line'], ['update', 'update line'], ['stop', 'line before stop'], ['uninstall', 'uninstall line']];

// What says how a pool of copies grows and shrinks
const POOL = ['warmup_queue', 'warmup_wait', 'scale_down_after', 'autoscale', 'busy_up', 'up_for', 'busy_down', 'down_for', 'cool_down'];

// What is changed in a service's Settings and not saved yet, a change each, for the bar that saves
// them: the field by its label, and was → now. A variable and a secret are said by the name alone,
// so that no value stands on the page twice.
//
//     was, now    the service as its form has it, as it is saved and as it is typed
//     said        what the page has other words for: {kind(type), place(text), policy(model),
//                 commands}, policy as pairs of a label and its words, commands what is changed in
//                 its command, a line each
//
//     ['port 4536 → 4600', 'MODE changed', 'sleeps after 10m → never']
function service_changes_said(was, now, said)
{
    const out = pair_changed('kind', said.kind(was.type), said.kind(now.type));
    out.push(...pair_changed('name', was.name, now.name), ...pair_changed('title', was.title, now.title), ...said.commands);
    for (const [name, label] of FIELDS) {
        out.push(...pair_changed(label, was[name], now[name]));
    }

    // An address and a socket file are one thing said two ways: the file is the one that counts
    out.push(...pair_changed('answers at', was.socket || was.upstream, now.socket || now.upstream));
    out.push(...pair_changed('machine', places_text(was.places, said.place), places_text(now.places, said.place)));
    out.push(...pair_changed('pid 1', init_text(was.init), init_text(now.init)));
    out.push(...pair_changed('fetched', prepull_text(was.prepull), prepull_text(now.prepull)));
    out.push(...texts_changed('device', was.devices, now.devices));
    for (const [name, label] of LINES.filter(v => (was[v[0]] !== now[v[0]]))) {
        out.push(`${label} ${change_word(was[name], now[name])}`);
    }

    const policy_now = said.policy(now);
    for (const [i, [label, text]] of said.policy(was).entries()) {
        out.push(...pair_changed(label, text, policy_now[i][1]));
    }

    out.push(...values_changed(was.env_kept.concat(was.env), now.env_kept.concat(now.env), 'variable'));
    out.push(...texts_changed('address', was.hosts.map(v => v.text), now.hosts.map(v => v.text)));
    out.push(...pair_changed('its path', path_text(was.strip_prefix), path_text(now.strip_prefix)));
    out.push(...pair_changed('sign-in', was.auth, now.auth), ...pair_changed('hands over to', was.redirect, now.redirect));
    out.push(...texts_changed('path', was.volumes.map(volume_text), now.volumes.map(volume_text)));
    out.push(...values_changed(was.secrets, now.secrets, 'secret').map(v => (v.startsWith('a secret') ? v : `secret ${v}`)));

    out.push(...pair_changed('copies', copies_text(was), copies_text(now)));
    out.push(...pair_changed('each takes', was.concurrency || 'any', now.concurrency || 'any'));
    if (POOL.some(v => (was[v] !== now[v]))) {
        out.push('how it grows and shrinks changed');
    }
    out.push(...targets_changed(was.brought, now.brought, said.place));
    return out;
}

function pair_changed(label, was, now)
{
    return (was === now) ? [] : [`${label} ${none_said(was)} → ${none_said(now)}`];
}

function none_said(value)
{
    return (value === '') ? 'none' : value;
}

function change_word(was, now)
{
    return (was === '') ? 'added' : ((now === '') ? 'removed' : 'changed');
}

// One text gone and one come are the same one changed; more of them are said each by itself
function texts_changed(label, was, now)
{
    const gone = was.filter(v => (v !== '') && (now.includes(v) === false));
    const come = now.filter(v => (v !== '') && (was.includes(v) === false));
    if ((gone.length === 1) && (come.length === 1)) {
        return pair_changed(label, gone[0], come[0]);
    }
    return gone.map(v => `${label} ${v} removed`).concat(come.map(v => `${label} ${v} added`));
}

// Rows of a name and a value. A row is the one it was by its key; taken away and written again under
// its name, it is that one too
function values_changed(was, now, what)
{
    const out = [];
    const met = [];
    for (const row of now) {
        const found = was.find(v => (v.key === row.key)) || was.find(v => (v.name === row.name) && (met.includes(v) === false));
        if (found !== undefined) {
            met.push(found);
        }
        if (row.name === '') {
            out.push(...((value_of(row) === '') ? [] : [`a ${what} with no name yet`]));
        }
        else if (found === undefined) {
            out.push(`${row.name} added`);
        }
        else if (found.name !== row.name) {
            out.push(`${found.name} → ${row.name}`);
        }
        else if (value_of(found) !== value_of(row)) {
            out.push(`${row.name} changed`);
        }
    }
    out.push(...was.filter(v => (met.includes(v) === false)).map(v => `${v.name} removed`));
    return out;
}

function value_of(row)
{
    return `${row.value}${row.copy_from || ''}`;
}

// Its port on other machines, each by the machine
function targets_changed(was, now, place)
{
    const out = pair_changed('port on other machines', was.port, now.port);
    for (const target of now.targets) {
        const found = was.targets.find(v => (v.key === target.key));
        if ((found === undefined) || (target_text(found) !== target_text(target))) {
            out.push(`port on ${target_name(target, place)} ${(found === undefined) ? 'added' : 'changed'}`);
        }
    }
    out.push(...was.targets.filter(v => now.targets.every(vv => (vv.key !== v.key))).map(v => `port on ${target_name(v, place)} removed`));
    return out;
}

function target_text(target)
{
    return JSON.stringify([target.remote, target.kind, target.socket, target.port]);
}

function target_name(target, place)
{
    if (target.remote === null) {
        return 'this host';
    }
    return (target.remote === '') ? 'a machine not picked yet' : place(target.remote);
}

function places_text(places, place)
{
    return places.map(v => v.text).filter(v => (v !== '')).map(place).join(', then ');
}

function init_text(on)
{
    return on ? 'docker\'s init' : 'the image itself';
}

function prepull_text(on)
{
    return on ? 'before the first visit' : 'at the first visit';
}

function path_text(is_off)
{
    return is_off ? 'taken off' : 'left on';
}

function volume_text(row)
{
    return ((row.source === '') && (row.target === '')) ? '' : `${(row.source === '') ? '' : `${row.source}:`}${row.target}`;
}

function copies_text(model)
{
    const max = model.max || '1';
    return ((model.min === '') || (model.min === max)) ? max : `${model.min} to ${max}`;
}

export default service_changes_said;
