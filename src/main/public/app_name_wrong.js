const RE_NAME = /^[a-z0-9][a-z0-9_-]*$/;

// Why a new app cannot be called that, '' when it can: as serviceman would refuse it
// (app_socket_put, app_file_browser_put, app_php_put, app_github_put), said before anything is sent
function app_name_wrong(name, names)
{
    if (name === '') {
        return 'A name first';
    }
    if (RE_NAME.test(name) === false) {
        return 'A name is small letters, digits, - and _, starting with a letter or a digit';
    }
    if (names.includes(name)) {
        return `${name} is taken: pick another name`;
    }
    return '';
}

export default app_name_wrong;
