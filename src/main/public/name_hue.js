// A colour of its own for a name, the same on every visit: a hue of 0 to 359 for an app's tile
function name_hue(name)
{
    let out = 0;
    for (const char of name) {
        out = ((out*31) + char.codePointAt(0)) % 360;
    }
    return out;
}

export default name_hue;
