// A list of names with `name` at `place` in it, whether or not it was there: the one that stood
// there goes after it
function names_put(names, name, place)
{
    const out = names.filter(v => v !== name);
    out.splice(place, 0, name);
    return out;
}

export default names_put;
