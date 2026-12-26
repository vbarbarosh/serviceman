// Whether a machine was only named so far: its agent has not dialled in yet, so nothing is known of
// it, and nothing is wrong with it. A serviceman from before it kept that says nothing of it
function machine_is_new(remote)
{
    return (remote.phase !== 'online') && (remote.linked_once === false);
}

export default machine_is_new;
