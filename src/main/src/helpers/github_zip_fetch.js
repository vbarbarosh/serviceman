const body_file_write = require('../body_file_write');
const github_headers = require('./github_headers');
const stream = require('stream');

// The zip GitHub makes of a repository, the one Download ZIP gives there, written to a file. It is
// asked for as anybody may ask, with no account, so a private repository is not there; GitHub's
// API, with its limit of questions an hour, is not used. With a token it is: Download ZIP takes none
// that reads one repository alone. What goes wrong is thrown as a sentence with a `status` for the
// caller to answer with.
//
//     given        what the address names (github_address_parse)
//     file         where the zip is written, the caller's to remove, whole or not
//     limit_bytes  a zip above it is refused
//     signal       ends it when whoever asked hangs up
//     token        one that may read its contents, or null for none
//
//     the folder in the repository that the address names, arcade/snake; '' for all of it
async function github_zip_fetch(given, file, limit_bytes, signal, token)
{
    const name = `${given.owner}/${given.repo}`;

    // HEAD is the branch a repository opens on, whatever it is called
    const words = (given.words.length === 0) ? ['HEAD'] : given.words;

    // A branch may have a / in its name, and the address does not say where it ends and the folder
    // begins: it is the shortest one GitHub has
    for (let i = 1, end = words.length; i <= end; ++i) {
        const answer = await zip_ask(name, words.slice(0, i), signal, token);
        if (answer.ok === false) {
            await answer.body.cancel();
            if (answer.status === 404) {
                continue;
            }
            throw failure(502, `GitHub answered ${answer.status} for ${name}: try again in a while`);
        }
        try {
            await body_file_write(stream.Readable.fromWeb(answer.body), file, limit_bytes);
        }
        catch (error) {
            throw failure((error.status === undefined) ? 502 : error.status, `the zip of ${name} was not read whole: ${error.message}`);
        }
        return words.slice(i).join('/');
    }
    const branch = (given.words.length === 0) ? '' : ` with a branch ${given.words[0]}`;
    throw failure(404, `GitHub has no public repository ${name}${branch}: a private one needs a token`);
}

async function zip_ask(name, words, signal, token)
{
    const branch = words.map(v => encodeURIComponent(v)).join('/');
    try {
        if (token === null) {
            return await fetch(`https://github.com/${name}/archive/${branch}.zip`, {signal});
        }

        // Answered with an address elsewhere, to which fetch goes on without the token
        return await fetch(`https://api.github.com/repos/${name}/zipball/${branch}`, {headers: github_headers(token), signal});
    }
    catch (error) {
        // fetch says "fetch failed", and what failed in its cause
        const why = (error.cause === undefined) ? error : error.cause;
        throw failure(502, `GitHub could not be reached: ${why.message || why.code}`);
    }
}

function failure(status, text)
{
    return Object.assign(new Error(text), {status});
}

module.exports = github_zip_fetch;
