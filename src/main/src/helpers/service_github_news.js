const github_address_parse = require('./github_address_parse');
const github_commit_last = require('./github_commit_last');
const github_commits_compare = require('./github_commits_compare');
const github_token_name = require('./github_token_name');
const github_token_read = require('./github_token_read');
const secrets_read = require('./secrets_read');
const service_commits = require('./service_commits');

// How a service stands with its repository on GitHub: the last commit there, and what runs here
// beside it. GitHub is asked each time, one question to three, and keeping quiet is an answer as
// well.
//
//     {address, repository, has_token, running, last, state, newer, trouble, failed}
//     repository   you/games; has_token whether one is kept for it
//     running      the commit that runs here, null when it is not known (service_commits)
//     last         the last commit there (github_commit_last), null when GitHub did not say
//     state        'same'      it runs here
//                  'newer'     there are commits after the one that runs here
//                  'older'     what runs here has commits that the last one there has not
//                  'apart'     both of these
//                  'absent'    GitHub does not have the commit that runs here
//                  'unknown'   what runs here is not known, or GitHub did not say
//     newer        how many commits are there that do not run here; null when it is not known: in
//                  a folder of a repository not each of them changed something
//     trouble      why GitHub did not say, {said, token}, token whether another one would help;
//                  null when it did
//     failed       how it went when that last commit was taken and did not come to run
//                  (service_commits); null when it was not tried
async function service_github_news(app, service, signal)
{
    const given = github_address_parse(service.github);
    const kept = service_commits.of(app, service.name);
    const out = {
        address: given.address,
        repository: `${given.owner}/${given.repo}`,
        has_token: (secrets_read(app).global[github_token_name(given)] !== undefined),
        running: kept.commit,
        last: null,
        state: 'unknown',
        newer: null,
        trouble: null,
        failed: null,
    };
    try {
        const token = github_token_read(app, given);
        out.last = await github_commit_last(given, token, signal);
        Object.assign(out, await stand(given, kept.commit, out.last, token, signal));
    }
    catch (error) {
        out.trouble = {said: error.message, token: (error.token === true)};
    }
    if ((kept.failed !== null) && ((out.last === null) || (out.last.commit === kept.failed.commit))) {
        out.failed = kept.failed;
    }
    return out;
}

// The two commits side by side, {state, newer}
async function stand(given, running, last, token, signal)
{
    if (running === null) {
        return {state: 'unknown', newer: null};
    }
    if (running === last.commit) {
        return {state: 'same', newer: 0};
    }
    const found = await github_commits_compare(given, running, last.commit, token, signal);
    if (found === null) {
        return {state: 'absent', newer: null};
    }
    if (found.newer === 0) {
        const is_same = (last.folder !== '') && await is_folder_same(given, running, last, token, signal);
        return {state: is_same ? 'same' : 'older', newer: 0};
    }
    return {state: (found.older === 0) ? 'newer' : 'apart', newer: (last.folder === '') ? found.newer : null};
}

// Whether what runs has only commits beside the folder after the last one there: the zip of a public
// repository is made of the last commit of all of it, whichever folder that one changed
async function is_folder_same(given, running, last, token, signal)
{
    const words = [running].concat(last.folder.split('/'));
    const here = await github_commit_last(Object.assign({}, given, {words}), token, signal);
    return (here.commit === last.commit);
}

module.exports = service_github_news;
