const agent_child_env = require('./agent_child_env');
const agent_engine_read = require('./agent_engine_read');
const agent_env_file = require('./agent_env_file');
const agent_services_dir = require('./agent_services_dir');
const env_from_engine = require('../../helpers/env_from_engine');
const path = require('path');
const program_line_argv = require('../../helpers/program_line_argv');
const secrets_env = require('../../helpers/secrets_env');
const shell_stream = require('../../helpers/shell_stream');

// One line of a program's life, run here. A folder written as a relative path is this
// machine's to place, and it places it under the agent's own services folder.
async function agent_program_step(options, params, say)
{
    const cwd = path.resolve(agent_services_dir(), ((params.cwd === null) || (params.cwd === undefined)) ? '.' : params.cwd);
    const engine = (typeof params.image === 'string') ? await agent_engine_read(options) : undefined;
    return await agent_env_file(params, function (secrets) {
        return shell_stream(program_line_argv(params.line, cwd, params.image, params.env, engine, params.user, secrets), {cwd, env: env_from_engine(engine, agent_child_env(secrets_env(secrets), params.env || {}))}, say);
    });
}

module.exports = agent_program_step;
