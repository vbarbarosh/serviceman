const fs = require('fs');
const secrets_path = require('./secrets_path');

// Everything kept here, in three parts:
//
//   global    a library of secrets, kept once and copied from
//   services  what one service reads, under the names its program asks for
//   env       the variables kept for a service, in its environment under their names; null for one
//             taken away that its config still has (service_env_kept)
//
// A secret belongs to one service: two services may both want a `token`, and they are not the
// same token. The library is where a value that serves several of them is written down once.
//
// The bags are keyed by names a request brings, so they have no prototype: a service or a
// secret called `constructor` is a name like any other, and never Object's own.
function secrets_read(app)
{
    let text;
    try {
        text = fs.readFileSync(secrets_path(app), 'utf8');
    }
    catch {
        return {global: bag_of(null), services: services_of(null), env: services_of(null)};
    }
    const kept = JSON.parse(text);
    if ((kept === null) || (typeof kept !== 'object') || Array.isArray(kept)) {
        return {global: bag_of(null), services: services_of(null), env: services_of(null)};
    }
    return {
        global: bag_of(kept.global),
        services: services_of(kept.services),
        env: services_of(kept.env, true),
    };
}

function bag_of(json, nulls)
{
    const out = Object.create(null);
    if ((json === null) || (json === undefined) || (typeof json !== 'object')) {
        return out;
    }
    for (const name of Object.keys(json)) {
        if ((typeof json[name] === 'string') || ((nulls === true) && (json[name] === null))) {
            out[name] = json[name];
        }
    }
    return out;
}

function services_of(json, nulls)
{
    const out = Object.create(null);
    if ((json === null) || (json === undefined) || (typeof json !== 'object')) {
        return out;
    }
    for (const name of Object.keys(json)) {
        out[name] = bag_of(json[name], nulls);
    }
    return out;
}

module.exports = secrets_read;
