const RE_SECRET = /pass|secret|token|key|credential|auth|cookie/i;

// Whether a value under this name may be a secret: a field of a body, a word of a query
function is_secret_name(name)
{
    return RE_SECRET.test(name);
}

module.exports = is_secret_name;
