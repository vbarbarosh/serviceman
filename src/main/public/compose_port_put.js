// A compose file's text with another port in the place of the one inside that it publishes: the
// last number of "127.0.0.1::8082", 8080:8082 or 8082, on a line of its own or alone in brackets
// after `ports:`, or `target: 8082`. The address and the port on the machine stay as they are.
// null when it does not stand in one place so: where to write it is then a person's to say.
//
//     text  the compose file as it is
function compose_port_put(text, from, to)
{
    const before = '[ \\t]*(?:-|ports:[ \\t]*\\[)[ \\t]*["\']?(?:[^\\s"\']*:)?|[ \\t]*(?:-[ \\t]*)?target:[ \\t]*';
    const after = '(?:/tcp)?["\']?[ \\t]*\\]?[ \\t]*(?:#.*)?$';
    const pattern = new RegExp(`^(${before})${from}(?=${after})`, 'gm');
    const found = text.match(pattern);
    if ((found === null) || (found.length > 1)) {
        return null;
    }
    return text.replace(pattern, (v, vv) => `${vv}${to}`);
}

export default compose_port_put;
