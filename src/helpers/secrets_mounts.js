const INSIDE_FILE = '/run/serviceman/secrets.tsv';
const INSIDE_COMMAND = '/usr/local/bin/secrets';

// What a container needs to answer `secrets <name>`: the file, and the command that reads it.
// Both read-only, because nothing in there has any business writing either. And the variables kept
// for it, in a file docker reads as it makes the container (agent_env_file).
function secrets_mounts(secrets)
{
    if ((secrets === null) || (secrets === undefined)) {
        return [];
    }
    const env_file = (secrets.env_file === undefined) ? [] : ['--env-file', secrets.env_file];
    if (secrets.tsv === undefined) {
        return env_file;
    }
    return [
        '--volume', `${secrets.tsv}:${INSIDE_FILE}:ro`,
        '--volume', `${secrets.script}:${INSIDE_COMMAND}:ro`,
    ].concat(env_file);
}

module.exports = secrets_mounts;
