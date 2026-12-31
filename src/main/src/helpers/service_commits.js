const fs = require('fs');
const path = require('path');

const FILE_MODE = 0o600;

// Which commit of its repository each service runs, kept in commits.json beside serviceman's other
// state. It is read from the zip a version came in (commit_from_zip): one that came another way, a
// folder or a zip picked on the page, is of no commit serviceman knows. What comes of a service
// removed or renamed meanwhile is nobody's, and is not kept.
//
//     {<service>: {commit, failed}}
//     commit   its 40 hex digits; null when it is not known
//     failed   the last commit taken from GitHub that did not come to run, until another version
//              does: {commit, title, at, error, step, said, kept}, as service_zip_replace throws
//              it; null for none
//
// service_commits.of(app, name)               one service's
// service_commits.put(app, name, commit)      a version came to run, null for one of no known commit
// service_commits.fail(app, name, failed)     one did not
// service_commits.rename(app, before, after)  a service's new name
// service_commits.forget(app, name)           a service that is gone from the config
function service_commits(app)
{
    if (app.commits === undefined) {
        app.commits = Object.assign(Object.create(null), read(app));
    }
    return app.commits;
}

service_commits.of = function (app, name) {
    return service_commits(app)[name] || {commit: null, failed: null};
};

service_commits.put = function (app, name, commit) {
    if (commit === null) {
        service_commits.forget(app, name);
        return;
    }
    keep(app, name, {commit, failed: null});
};

service_commits.fail = function (app, name, failed) {
    keep(app, name, {commit: service_commits.of(app, name).commit, failed});
};

service_commits.rename = function (app, before, after) {
    const commits = service_commits(app);
    if (commits[before] === undefined) {
        return;
    }
    commits[after] = commits[before];
    delete commits[before];
    write(app);
};

service_commits.forget = function (app, name) {
    const commits = service_commits(app);
    if (commits[name] === undefined) {
        return;
    }
    delete commits[name];
    write(app);
};

function keep(app, name, kept)
{
    if (app.service_by_name[name] === undefined) {
        return;
    }
    service_commits(app)[name] = kept;
    write(app);
}

function read(app)
{
    try {
        return JSON.parse(fs.readFileSync(path.resolve(app.state_dir, 'commits.json'), 'utf8'));
    }
    catch {
        return {};
    }
}

// Written whole and then moved in, so a crash never leaves half a file
function write(app)
{
    const file = path.resolve(app.state_dir, 'commits.json');
    fs.mkdirSync(path.dirname(file), {recursive: true});
    fs.writeFileSync(`${file}.tmp`, `${JSON.stringify(service_commits(app), null, 4)}\n`, {mode: FILE_MODE});
    fs.renameSync(`${file}.tmp`, file);
}

module.exports = service_commits;
