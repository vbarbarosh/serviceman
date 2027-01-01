const RE_TOKEN = /^[\x21-\x7e]+$/;

// A token of GitHub's as it was typed, or as Secrets keeps it, without the spaces a copy brings
// along; null for none. One with anything in it that no token has is refused here: fetch would
// refuse it too, with the whole of it in its error.
function github_token_from_text(text)
{
    const out = ((text === undefined) || (text === null)) ? '' : String(text).trim();
    if (out === '') {
        return null;
    }
    if (RE_TOKEN.test(out) === false) {
        throw Object.assign(new Error('Invalid GitHub token'), {status: 400, token: true});
    }
    return out;
}

module.exports = github_token_from_text;
