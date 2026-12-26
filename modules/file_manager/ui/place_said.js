// What is to be known of the folder a move or a copy is to go into, said under the question before
// it is answered: {text, stops}, stops for one the disk would refuse; null for nothing to say
//
//     found     what is there, as the folder's field found it: {path, is, why}
//     target    the machine a copy goes to: {title, online}; null for a move, which stays on its own
function place_said(found, target)
{
    if ((target !== null) && (target.online === false)) {
        return {text: `${target.title} is not connected now: the copy begins once it is back.`, stops: false};
    }
    const place = (target === null) ? found.path : `${found.path} on ${target.title}`;
    if (found.is === 'file') {
        return {text: `${place} is a file: pick a folder.`, stops: true};
    }
    if (found.is === 'none') {
        return (target === null) ? {text: `There is no ${place}: make it first, with New folder.`, stops: true} : {text: `There is no ${place}: the copy makes it.`, stops: false};
    }
    if (found.is === 'closed') {
        return {text: `${place} cannot be read: ${found.why}.`, stops: false};
    }
    return null;
}

export default place_said;
