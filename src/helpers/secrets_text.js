// The secrets of a service as its file on the machine has them, for the `secrets` command to read: a line
// each, the name, a tab and the value
function secrets_text(secrets)
{
    const lines = [];
    for (const name of Object.keys(secrets)) {
        // One line each, whatever the value is: a newline in a secret is a newline in the file
        // otherwise, and the next name would be read as part of the last value
        lines.push(`${name}\t${String(secrets[name]).replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/\t/g, '\\t')}`);
    }
    return `${lines.join('\n')}\n`;
}

module.exports = secrets_text;
