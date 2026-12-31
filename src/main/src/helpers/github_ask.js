const github_headers = require('./github_headers');
const plural = require('@vbarbarosh/node-helpers/src/plural');

const TIMEOUT_MS = 30*1000;

// One question to GitHub's API about a repository, and its answer, read from JSON. What goes wrong
// is thrown as a sentence with a `status` for the caller to answer with, and `token`, whether
// another token would help. GitHub's own 401 is not among them: the page takes one for its own
// sign-in.
//
//     given   the repository, {owner, repo} (github_address_parse)
//     what    what is asked of it: commits?per_page=1
//     token   one that may read its contents, or null: anybody may ask of a public repository, 60
//             questions an hour from one address
//     signal  ends it when whoever asked hangs up
async function github_ask(given, what, token, signal)
{
    let answer;
    let text;

    const name = `${given.owner}/${given.repo}`;
    try {
        answer = await fetch(`https://api.github.com/repos/${name}/${what}`, {headers: github_headers(token), signal: AbortSignal.any([signal, AbortSignal.timeout(TIMEOUT_MS)])});
        text = await answer.text();
    }
    catch (error) {
        // fetch says "fetch failed", and what failed in its cause
        const why = (error.cause === undefined) ? error : error.cause;
        throw failure(502, `GitHub could not be reached: ${why.message || why.code}`);
    }
    const json = json_from_text(text);
    if (answer.ok && (json !== null)) {
        return json;
    }
    throw refusal(name, answer, ((json === null) || (typeof json.message !== 'string')) ? '' : json.message, token);
}

// What GitHub's answer means, and what whoever asked can do about it
//
//     said  its own words
function refusal(name, answer, said, token)
{
    const wait_s = seconds_to_wait(answer);
    if (wait_s !== null) {
        const minutes = Math.max(1, Math.ceil(wait_s/60));
        if (token === null) {
            return failure(429, plural(minutes, 'GitHub answers no more questions from here for a minute: without a token it takes 60 an hour', 'GitHub answers no more questions from here for # minutes: without a token it takes 60 an hour'), true);
        }
        return failure(429, plural(minutes, `GitHub answers no more questions with the token for ${name} for a minute`, `GitHub answers no more questions with the token for ${name} for # minutes`));
    }
    if (answer.status === 401) {
        return failure(400, `GitHub does not take the token for ${name}: it expired, was taken back, or was not copied whole`, true);
    }
    if ((answer.status === 403) && (token !== null)) {
        return failure(400, `GitHub refused the token for ${name}, which has to read its contents: ${said}`, true);
    }
    if (answer.status === 404) {
        return failure(404, (token === null) ? `GitHub has no public repository ${name}: a private one needs a token` : `GitHub has no repository ${name} that this token may read: check the name, and that the token has this repository, with Contents: Read-only`, true);
    }
    if (answer.status === 409) {
        return failure(409, `${name} is empty: it has no commit yet`);
    }
    return failure(502, `GitHub answered ${answer.status} for ${name}: try again in a while`);
}

// How long GitHub asks to be left alone, null when it does not: too many questions are answered
// 403 or 429, and a token that may not is 403 too
function seconds_to_wait(answer)
{
    if ([403, 429].includes(answer.status) === false) {
        return null;
    }
    if (answer.headers.get('retry-after') !== null) {
        return Number(answer.headers.get('retry-after'));
    }
    if (answer.headers.get('x-ratelimit-remaining') === '0') {
        return Number(answer.headers.get('x-ratelimit-reset')) - Date.now()/1000;
    }
    return (answer.status === 429) ? 60 : null;
}

function json_from_text(text)
{
    try {
        return JSON.parse(text);
    }
    catch {
        return null;
    }
}

function failure(status, text, token)
{
    return Object.assign(new Error(text), {status, token: (token === true)});
}

module.exports = github_ask;
