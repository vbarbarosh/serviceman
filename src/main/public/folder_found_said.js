// What is to be known of the folder picked in a form before the form is sent, said under its field:
// {text, tone}, tone 'bad' for one that cannot be it and 'warn' for one that may be wrong; null for
// nothing to say, and while the form has another folder than the one looked at.
//
//     found       what is there, as its field found it, {path, is, why}; null before it looked
//     path        the folder the form has
//     none_says   what a folder that is not there leads to, '' where it is made
function folder_found_said(found, path, none_says)
{
    if ((found === null) || (found.path !== path)) {
        return null;
    }
    if (found.is === 'file') {
        return {text: `${path} is a file: pick a folder`, tone: 'bad'};
    }
    if (found.is === 'not_empty') {
        return {text: `${path} has files of its own: nothing is mounted over them`, tone: 'warn'};
    }
    if ((found.is === 'none') && (none_says !== '')) {
        return {text: `${path} is not there: ${none_says}`, tone: 'warn'};
    }
    if (found.is === 'closed') {
        return {text: `${path} cannot be read: ${found.why}`, tone: 'warn'};
    }
    return null;
}

export default folder_found_said;
