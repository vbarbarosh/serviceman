const agent_dir = require('./agent_dir');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const FILE_MODE = 0o600;
const RE_FILE = /\.env$/;

// The variables kept for a service, params.env_kept, handed to the one docker or podman command that
// runs it, as a person would hand them: `docker run --env-file <file>`, a line NAME=value for each,
// readable by nobody else and there for as long as that command runs. On docker's own line every
// process of the machine could read them, and in its environment they would be docker's before they
// were the program's: a DOCKER_HOST among them would send it to another docker.
//
//     work   the command, called with the secrets it was given, params.secrets, and the file in them
//            as env_file; with those alone when no variables are kept
async function agent_env_file(params, work)
{
    const env = (params.env_kept === undefined) ? {} : params.env_kept;
    const names = Object.keys(env);
    if (names.length === 0) {
        return await work(params.secrets);
    }
    const file = path.join(secrets_dir(), `${crypto.randomUUID()}.env`);
    fs.mkdirSync(secrets_dir(), {recursive: true});
    try {
        fs.writeFileSync(file, names.map(v => `${v}=${env[v]}\n`).join(''), {mode: FILE_MODE, flag: 'wx'});
        return await work(Object.assign({}, params.secrets, {env_file: file}));
    }
    finally {
        fs.rmSync(file, {force: true});
    }
}

// The files of an agent that was stopped while a command ran, taken away as the next one starts
agent_env_file.sweep = function () {
    if (fs.existsSync(secrets_dir()) === false) {
        return;
    }
    for (const name of fs.readdirSync(secrets_dir()).filter(v => RE_FILE.test(v))) {
        fs.rmSync(path.join(secrets_dir(), name), {force: true});
    }
};

function secrets_dir()
{
    return path.join(agent_dir(), 'secrets');
}

module.exports = agent_env_file;
