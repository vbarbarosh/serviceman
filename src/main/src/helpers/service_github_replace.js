const fs = require('fs');
const github_address_parse = require('./github_address_parse');
const github_commit_last = require('./github_commit_last');
const github_token_read = require('./github_token_read');
const github_zip_fetch = require('./github_zip_fetch');
const log_event = require('./log_event');
const os = require('os');
const path = require('path');
const service_commits = require('./service_commits');
const service_zip_replace = require('./service_zip_replace');

// An app folder, or a docker service kept as a folder, takes the last commit of its repository on
// GitHub: the zip of that very commit is fetched, and goes the way of one sent from the page
// (service_zip_replace), its data/ kept, bin/build run, the version before back when the new one
// does not start. Once asked for it goes to its end: nobody has to wait for it. One that fails is
// kept with why, for whoever looks later (service_commits). Where the last commit runs already,
// nothing is done.
//
//     limit_bytes   a zip above it is refused
//
//     {commit, taken, data_dropped, data_files, files, bytes}
//     commit   the last one (github_commit_last)
//     taken    false when it ran here already; there is nothing of files then
async function service_github_replace(app, service, limit_bytes)
{
    let last = null;

    if (service.state.work !== null) {
        throw failure(409, `${service.name} is busy ${service.state.work}: try again when it is done`);
    }
    const given = github_address_parse(service.github);
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'serviceman-zip-'));
    const zip = path.join(dir, 'app.zip');
    const {signal} = new AbortController();
    try {
        service.state.work = 'fetching its new version from GitHub';
        service.state.doing = service.state.work;
        try {
            const token = github_token_read(app, given);
            last = await github_commit_last(given, token, signal);
            if (last.commit === service_commits.of(app, service.name).commit) {
                return {commit: last, taken: false};
            }
            await github_zip_fetch(Object.assign({}, given, {words: [last.commit]}), zip, limit_bytes, signal, token);
        }
        finally {
            service.state.work = null;
            service.state.doing = null;
        }

        // Saved, renamed or removed while it was fetched: what was asked for was of the one before
        if (app.service_by_name[service.name] !== service) {
            throw failure(409, `${service.name} was changed while its new version was fetched: try again`);
        }
        const done = await service_zip_replace(app, service, zip, undefined, signal, undefined, {name: `${given.owner}/${given.repo}`, folder: last.folder});
        log_event(app, 'service_github_replace', {service: service.name, address: given.address, commit: last.commit});
        return Object.assign({commit: last, taken: true}, done);
    }
    catch (error) {
        if (last !== null) {
            service_commits.fail(app, service.name, {commit: last.commit, title: last.title, at: Date.now(), error: error.message, step: error.step || 'fetch', said: error.said || [], kept: error.kept || null});
        }
        throw error;
    }
    finally {
        fs.rmSync(dir, {recursive: true, force: true});
    }
}

function failure(status, text)
{
    return Object.assign(new Error(text), {status});
}

module.exports = service_github_replace;
