const crypto = require('crypto');
const http = require('http');
const path = require('path');
const zip_bytes = require('./fixtures/zip_bytes');

const FAKE_GITHUB = path.join(__dirname, 'fake_github.js');

// GitHub stood in for, on a port of this computer: the repositories a test pushes to, with what
// serviceman asks of them. A serviceman started after it asks it (fake_github.js), and so does this
// process while the test runs. A private repository is there for its token alone, and a token no
// repository has is refused, as GitHub does both.
//
//     const github = await github_stand(t);
//     github.repository_add('you/notes', 'github_pat_1');     private; public with no token
//     const commit = github.push('you/notes', {title: 'First', files: {'bin/run': '…'}});
//
//     {repository_add, push, repositories, asks, answer}
//     push          one more commit on a branch, main when none is named, its files all there are:
//                   {branch, title, at, files}; gives its 40 hex digits
//     repositories  {'you/notes': {token, branches: {main: [commit, …]}, commits: {<commit>: …}}}, for a
//                   test to change
//     asks          what it was asked, in order: [path, the token it came with or null]
//     answer        null, or a function that answers in place of GitHub: (req, res, answer_own),
//                   answer_own() for what GitHub would say
async function github_stand(t)
{
    const out = {repositories: {}, asks: [], answer: null, repository_add, push};
    const fetch_before = globalThis.fetch;
    const server = http.createServer(function (req, res) {
        const token = (req.headers.authorization === undefined) ? null : req.headers.authorization.replace(/^Bearer /, '');
        out.asks.push([req.url, token]);
        if (out.answer === null) {
            answer_own();
            return;
        }
        out.answer(req, res, answer_own);

        function answer_own() {
            github_answer(out.repositories, new URL(req.url, `http://${req.headers.host}`), token, res);
        }
    });
    await new Promise(v => server.listen(0, '127.0.0.1', v));
    const url = `http://127.0.0.1:${server.address().port}`;
    Object.assign(process.env, {FAKE_GITHUB_URL: url, NODE_OPTIONS: `--require=${FAKE_GITHUB}`});
    globalThis.fetch = function (address, options) {
        return fetch_before(String(address).replace(/^https:\/\/(api\.)?github\.com/, url), options);
    };
    t.after(function () {
        delete process.env.FAKE_GITHUB_URL;
        delete process.env.NODE_OPTIONS;
        globalThis.fetch = fetch_before;
        server.close();
        server.closeAllConnections();
    });
    return out;

    function repository_add(name, token) {
        out.repositories[name] = {token: (token === undefined) ? null : token, branches: {}, commits: {}};
    }

    function push(name, {branch, title, at, files}) {
        const {branches, commits} = out.repositories[name];
        const on = (branch === undefined) ? 'main' : branch;
        const before = branches[on] || branches.main || [];
        const commit = crypto.createHash('sha1').update(JSON.stringify([before, title, files])).digest('hex');
        branches[on] = before.concat([commit]);
        commits[commit] = {commit, title, at: (at === undefined) ? '2030-01-02T10:00:00Z' : at, files, history: branches[on]};
        return commit;
    }
}

function github_answer(repositories, url, token, res)
{
    const [, owner, repo, kind, rest] = /^\/(?:repos\/)?([^/]+)\/([^/]+)\/(commits|compare|zipball|archive|codeload)\/?(.*)$/.exec(decodeURIComponent(url.pathname)) || [];
    const name = `${owner}/${repo}`;
    const known = Object.values(repositories).some(v => v.token === token);
    if ((token !== null) && (known === false)) {
        json_send(res, 401, {message: 'Bad credentials'});
        return;
    }
    const found = repositories[name];

    // What Download ZIP gives is there for a browser that is signed in, and for no token
    const is_seen = (found !== undefined) && ((found.token === null) || ((found.token === token) && (kind !== 'archive')) || (kind === 'codeload'));
    if (is_seen === false) {
        json_send(res, 404, {message: 'Not Found'});
        return;
    }
    if (Object.keys(found.commits).length === 0) {
        json_send(res, 409, {message: 'Git Repository is empty.'});
        return;
    }
    if (kind === 'commits') {
        const last = commit_at(found, url.searchParams.get('sha') || 'main');
        const folder = url.searchParams.get('path');
        if (last === undefined) {
            json_send(res, 404, {message: 'No commit found for SHA'});
            return;
        }
        const history = last.history.map(v => found.commits[v]).reverse();
        const changed = (folder === null) ? history : history.filter((v, i) => under(v, folder) !== under(history[i + 1], folder));
        json_send(res, 200, changed.slice(0, 1).map(v => ({sha: v.commit, html_url: `https://github.com/${name}/commit/${v.commit}`, commit: {message: `${v.title}\n\nAnd more of it`, committer: {date: v.at}}})));
        return;
    }
    if (kind === 'compare') {
        const [from, to] = rest.split('...').map(v => found.commits[v]);
        if ((from === undefined) || (to === undefined)) {
            json_send(res, 404, {message: 'Not Found'});
            return;
        }
        json_send(res, 200, {ahead_by: to.history.filter(v => (from.history.includes(v) === false)).length, behind_by: from.history.filter(v => (to.history.includes(v) === false)).length});
        return;
    }
    const zipped = commit_at(found, rest.replace(/\.zip$/, ''));
    if (zipped === undefined) {
        json_send(res, 404, {message: 'Not Found'});
        return;
    }
    if (kind === 'zipball') {
        // Another host than the one that was asked, as codeload.github.com is
        res.writeHead(302, {location: `http://localhost:${url.port}/${name}/codeload/${zipped.commit}`});
        res.end();
        return;
    }
    res.end(repository_zip(repo, zipped));
}

// A commit by its digits or by its branch; HEAD is the branch a repository opens on
function commit_at(repository, ref)
{
    const branch = repository.branches[(ref === 'HEAD') ? 'main' : ref];
    return repository.commits[(branch === undefined) ? ref : branch[branch.length - 1]];
}

// What a commit has in a folder, as one text to compare; '[]' for nothing
function under(commit, folder)
{
    return JSON.stringify(Object.entries((commit === undefined) ? {} : commit.files).filter(v => v[0].startsWith(`${folder}/`)));
}

// The zip GitHub makes of a commit: all in one folder, named after the repository and the commit,
// which is the zip's comment as well
function repository_zip(repo, {commit, files})
{
    const top = `${repo}-${commit}/`;
    const entries = Object.entries(files).map(v => ({name: `${top}${v[0]}`, bytes: Buffer.from(v[1]), mode: v[0].startsWith('bin/') ? 0o755 : 0o644}));
    return zip_bytes([{name: top, bytes: null}].concat(entries), {comment: commit});
}

function json_send(res, status, json)
{
    res.writeHead(status, {'content-type': 'application/json; charset=utf-8'});
    res.end(JSON.stringify(json));
}

module.exports = github_stand;
