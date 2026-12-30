const RE_NAME = /TOKEN|SECRET|PASSWORD|PASSWD|CREDENTIAL|API_?KEY|(^|_)(PASS|PWD|KEY)(_|$)/i;
// postgres://shop:hunter2@db/shop
const RE_URL_PASSWORD = /^[a-z][a-z0-9+.-]*:\/\/[^/\s:@]*:[^/\s@]+@/i;

// Whether a variable is one to keep from sight, as its name or its value has it: APP_TOKEN, or a
// URL with a password in it
function env_is_secret(name, value)
{
    return RE_NAME.test(name) || RE_URL_PASSWORD.test(value);
}

export default env_is_secret;
