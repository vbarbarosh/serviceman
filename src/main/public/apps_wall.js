// The wall in front of every app and of their page, '' for none: apps.auth of the config
//
//     state   the status
function apps_wall(state)
{
    const {apps} = state;
    return ((apps !== undefined) && (apps !== null) && (typeof apps.auth === 'string')) ? apps.auth : '';
}

export default apps_wall;
