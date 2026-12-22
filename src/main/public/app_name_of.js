// The most letters one label of an address holds, and so an app's name
const LETTERS = 63;

// A name serviceman takes for an app, from a file's or a folder's: lowercase letters, digits,
// - and _, starting with a letter or a digit; app when nothing of it is left
function app_name_of(raw)
{
    const cleaned = raw.toLowerCase().replace(/[^a-z0-9_-]+/g, '-').replace(/^[-_]+/, '').slice(0, LETTERS).replace(/-+$/, '');
    return (cleaned === '') ? 'app' : cleaned;
}

export default app_name_of;
