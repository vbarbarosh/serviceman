const app_address_of = require('./app_address_of');
const app_files_put = require('./app_files_put');
const fs = require('fs');
const github_address_parse = require('./github_address_parse');
const github_commit_last = require('./github_commit_last');
const github_token_from_text = require('./github_token_from_text');
const github_token_read = require('./github_token_read');
const github_token_write = require('./github_token_write');
const github_zip_fetch = require('./github_zip_fetch');
const log_event = require('./log_event');
const os = require('os');
const path = require('path');
const service_github_replace = require('./service_github_replace');

// An app of files taken from a repository on GitHub, or from one folder of it: its zip is
// fetched there and put in place as one sent to serviceman is (app_files_put), and the address is
// kept in the config. A new name is a new app. A name that has this address already is taken again,
// as it is on GitHub now, and so is an app folder that has it (service_github_replace); any other
// name in the config is taken.
//
//     address      as it is in the browser, https://github.com/you/games
//     limit_bytes  a zip above it is refused
//     signal       ends it when whoever asked hangs up; an app folder goes on to its end
//     typed        for a private repository, a token that may read its contents, kept once GitHub
//                  has answered it; '' or undefined for the one kept already, or none
//
//     {service, made, files, bytes, address, public}, as app_files_put says it; for an app folder
//     what service_github_replace says of it besides
async function app_github_put(app, name, address, limit_bytes, signal, typed)
{
    const given = github_address_parse(address);
    if (given === null) {
        throw failure(400, 'an app from GitHub starts with the address of its repository: https://github.com/you/games, or of a folder in it');
    }
    const before = app.service_by_name[name];
    if ((before !== undefined) && (before.github !== given.address)) {
        throw failure(409, `${name} is taken: pick another name for the app`);
    }
    if ((before !== undefined) && (before.type !== 'files')) {
        const done = await service_github_replace(app, before, limit_bytes);
        return Object.assign({service: before, made: false}, done, app_address_of(app, before));
    }
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'serviceman-zip-'));
    try {
        const zip = path.join(dir, 'app.zip');
        const token = github_token_from_text(typed);
        const folder = await zip_fetch(given, zip, limit_bytes, signal, (token === null) ? github_token_read(app, given) : token);
        const out = await app_files_put(app, name, zip, undefined, signal, {name: `${given.owner}/${given.repo}`, address: given.address, folder});
        if (token !== null) {
            github_token_write(app, given, token);
        }
        log_event(app, 'app_github_put', {service: name, address: given.address});
        return out;
    }
    finally {
        fs.rmSync(dir, {recursive: true, force: true});
    }
}

// The folder of the repository that the address names. With a token GitHub's API is asked first: it
// says what is wrong with one, where the zip alone is only not there
async function zip_fetch(given, zip, limit_bytes, signal, token)
{
    if (token === null) {
        return github_zip_fetch(given, zip, limit_bytes, signal, null);
    }
    const last = await github_commit_last(given, token, signal);
    await github_zip_fetch(Object.assign({}, given, {words: [last.commit]}), zip, limit_bytes, signal, token);
    return last.folder;
}

function failure(status, text)
{
    return Object.assign(new Error(text), {status});
}

module.exports = app_github_put;
