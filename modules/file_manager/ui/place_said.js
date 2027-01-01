// What is to be known of the folder a move or a copy is to go into, said under the question before
// it is answered: {text, stops}, stops for one the disk would refuse; null for nothing to say
//
//     found     what is there, as the folder's field found it: {path, is, why}
//     target    the machine a copy goes to: {title, online}; null for a move, which stays on its own
function place_said(found, target)
{
    if ((target !== null) && (target.online === false)) {
        return {text: `Queued until ${target.title} is online`, stops: false};
    }
    const place = (target === null) ? found.path : `${found.path} on ${target.title}`;
    if (found.is === 'file') {
        return {text: 'Not a folder', stops: true};
    }
    if (found.is === 'none') {
        return (target === null) ? {text: `Not found: ${place}`, stops: true} : {text: 'New folder', stops: false};
    }
    if (found.is === 'closed') {
        return {text: `Failed to read ${place}: ${found.why}`, stops: false};
    }
    return null;
}

export default place_said;
