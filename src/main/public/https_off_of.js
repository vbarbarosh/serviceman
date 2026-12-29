// Why the apps' tailnet links are http, {why, fix, link}, as Health says it; null while they are https
// or nothing is known.
//
//     state   the status
function https_off_of(state)
{
    const {tailnet} = state;
    return ((tailnet === undefined) || (tailnet === null) || (tailnet.https_off === undefined)) ? null : tailnet.https_off;
}

export default https_off_of;
