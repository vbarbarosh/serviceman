// Whether serviceman answers the apps' names on the tailnet (apps.dns): their names under the apps
// domain then open on every device of it, on serviceman's own port
//
//     state   the status
function apps_names_on(state)
{
    const {apps} = state;
    return (apps !== undefined) && (apps !== null) && (apps.domain !== null) && (apps.dns !== null) && (apps.dns !== undefined);
}

export default apps_names_on;
