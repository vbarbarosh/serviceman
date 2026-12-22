// The first name for a new app that no service has: files, or files-2 once there is a files
function app_name_free(name, names)
{
    let out = name;
    for (let i = 2; names.includes(out); ++i) {
        out = `${name}-${i}`;
    }
    return out;
}

export default app_name_free;
