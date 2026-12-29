// As base64 writes it, or as it is written for an address
const RE_BASE64 = /^[A-Za-z0-9+/_-]+={0,2}$/;
const RE_NAME = /^[A-Za-z_][A-Za-z0-9_]*$/;
// The end of a line, or a byte no environment holds
const RE_VALUE_BROKEN = /[\r\n\0]/;
// What a program is given whatever its owner says: the port it is to listen on, and what its image
// or the `secrets` command goes by
const NAMES_GIVEN = ['HOME', 'PATH', 'PORT', 'SERVICEMAN_SECRETS'];
const EXAMPLE = '{"APP_URL": "https://example.com"}';

// The variables a call gives an app, {NAME: value} with null for one to take away, out of the bytes of
// a JSON object. What is wrong with them is thrown as a 400 that names the variable, and never says a
// value: what an answer says, a log says too.
function app_env_read(bytes)
{
    let out;
    try {
        out = JSON.parse(new TextDecoder('utf-8', {fatal: true}).decode(bytes));
    }
    catch {
        // Its own words quote what they could not read
        out = null;
    }
    if ((out === null) || (typeof out !== 'object') || Array.isArray(out)) {
        throw failure(`the variables are not a JSON object of names and values, like ${EXAMPLE}`);
    }
    for (const name of Object.keys(out)) {
        if (RE_NAME.test(name) === false) {
            throw failure(`${JSON.stringify(name)} is no name for a variable: letters, digits and _, and no digit first`);
        }
        if (NAMES_GIVEN.includes(name)) {
            throw failure(`${name} is not the app's to be given: serviceman or its image sets it`);
        }
        if ((out[name] !== null) && (typeof out[name] !== 'string')) {
            throw failure(`${name}: a value is a text, or null to take the variable away`);
        }
        if ((out[name] !== null) && RE_VALUE_BROKEN.test(out[name])) {
            throw failure(`${name}: a value is one line, and this one has a line break or a zero byte in it`);
        }
    }
    return out;
}

// Those of the header X-App-Env, the same JSON as base64; none without it
app_env_read.header = function (text) {
    if ((text === undefined) || (text === '')) {
        return {};
    }
    if (RE_BASE64.test(text) === false) {
        throw failure(`X-App-Env is not base64: it is printf '${EXAMPLE}' | base64 -w0`);
    }
    return app_env_read(Buffer.from(text, 'base64'));
};

function failure(text)
{
    return Object.assign(new Error(text), {status: 400, step: 'check', said: []});
}

module.exports = app_env_read;
