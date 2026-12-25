const app_files_put = require('./app_files_put');
const fs = require('fs');
const github_address_parse = require('./github_address_parse');
const github_zip_fetch = require('./github_zip_fetch');
const log_event = require('./log_event');
const os = require('os');
const path = require('path');

// An app of files taken from a public repository on GitHub, or from one folder of it: its zip is
// fetched there and put in place as one sent to serviceman is (app_files_put), and the address is
// kept in the config. A new name is a new app. A name that has this address already is taken again,
// as it is on GitHub now; any other name in the config is taken.
//
//     address      as it is in the browser, https://github.com/you/games
//     limit_bytes  a zip above it is refused
//     signal       ends it when whoever asked hangs up
//
//     {service, made, files, bytes, address, public}, as app_files_put says it
async function app_github_put(app, name, address, limit_bytes, signal)
{
    const given = github_address_parse(address);
    if (given === null) {
        throw failure(400, 'an app from GitHub starts with the address of its repository: https://github.com/you/games, or of a folder in it');
    }
    const before = app.service_by_name[name];
    if ((before !== undefined) && (before.github !== given.address)) {
        throw failure(409, `${name} is taken: pick another name for the app`);
    }
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'serviceman-zip-'));
    try {
        const zip = path.join(dir, 'app.zip');
        const folder = await github_zip_fetch(given, zip, limit_bytes, signal);
        const out = await app_files_put(app, name, zip, undefined, signal, {name: `${given.owner}/${given.repo}`, address: given.address, folder});
        log_event(app, 'app_github_put', {service: name, address: given.address});
        return out;
    }
    finally {
        fs.rmSync(dir, {recursive: true, force: true});
    }
}

function failure(status, text)
{
    return Object.assign(new Error(text), {status});
}

module.exports = app_github_put;
