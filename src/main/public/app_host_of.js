// Where a new app answers, from its name, beside serviceman's own: my_notes at
// my-notes.localhost, as serviceman names it (app_files_put)
//
//     suffix    what comes after the name: localhost for serviceman.localhost
function app_host_of(name, suffix)
{
    return `${name.replace(/_/g, '-')}.${suffix}`;
}

export default app_host_of;
