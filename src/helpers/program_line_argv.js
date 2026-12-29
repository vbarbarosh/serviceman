// The command line for one line of a program's life. In a container when the service names an
// image — the folder is mounted at /app and the line runs there, so `npm install` needs npm in
// the image and nothing on the machine — and on the machine itself when it does not. `engine` is
// what runs it (agent_engine_read), and docker when it is not said.
const image_name_complete = require('./image_name_complete');
const program_user = require('./program_user');
const secrets_mounts = require('./secrets_mounts');

const INSIDE = '/app';

function program_line_argv(line, dir, image, env, engine, user, secrets)
{
    if ((image === null) || (image === undefined) || (image === '')) {
        return ['/bin/sh', '-c', line];
    }
    const out = [(engine === undefined) ? 'docker' : engine.command, 'run', '--rm', '--volume', `${dir}:${INSIDE}`, '--workdir', INSIDE].concat(program_user(user, engine)).concat(secrets_mounts(secrets));
    for (const name of Object.keys(((env === undefined) || (env === null)) ? {} : env)) {
        out.push('--env', `${name}=${env[name]}`);
    }
    out.push(image_name_complete(image, engine), '/bin/sh', '-c', line);
    return out;
}

module.exports = program_line_argv;
