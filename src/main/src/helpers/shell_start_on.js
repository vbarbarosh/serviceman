const assert_remote_has_init = require('./assert_remote_has_init');
const database_env = require('./database_env');
const folder_env = require('./folder_env');
const program_docker_start = require('./program_docker_start');
const program_env = require('./program_env');
const program_install = require('./program_install');
const program_spec_hash = require('./program_spec_hash');
const remote_call = require('./remote_call');
const remote_devices_refusal = require('./remote_devices_refusal');
const secrets_deliver = require('./secrets_deliver');
const secrets_env = require('../../../helpers/secrets_env');
const service_with_env_kept = require('./service_with_env_kept');

// A program on the machine that will carry it: put its folder in place if there is an install
// line, then run it. The agent holds the child, and what comes back is the address on that
// machine — which is where its tunnel dials.
async function shell_start_on(app, remote, service, instance)
{
    if (service.image !== null) {
        await assert_remote_has_init(app, remote);

        // Said before its folder is set up and its image fetched
        const refused = await remote_devices_refusal(app, remote, service.devices);
        if (refused !== '') {
            throw new Error(refused);
        }
    }
    await program_install(app, remote, service);
    const secrets = await secrets_deliver(app, remote, service);
    // With an image the program is a container of ours from here on, wherever it runs
    if (service.image !== null) {
        return await program_docker_start(app, remote, service, instance, secrets);
    }
    const laid = service_with_env_kept(app, remote, service);
    const answer = await remote_call(app, remote, 'program_start', {
        name: service.name,
        slot: instance.slot,
        cwd: service.cwd,
        argv: shell_argv(service),
        env: Object.assign({}, secrets_env(secrets), program_env(laid), await folder_env(app, remote, service), database_env(app, remote, service, false)),
        // The machine keeps this start under it, so that its door can start the program again
        // while the definition is the same (doors_table)
        spec: program_spec_hash(laid),
    });
    instance.pid = answer.pid;
    return (service.port === null) ? null : {host: '127.0.0.1', port: service.port};
}

function shell_argv(service)
{
    return (Array.isArray(service.argv) && (service.argv.length > 0)) ? service.argv : ['/bin/sh', '-c', service.command];
}

module.exports = shell_start_on;
