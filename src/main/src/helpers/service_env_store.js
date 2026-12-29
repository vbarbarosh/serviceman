const docker_container_name = require('./docker_container_name');
const docker_shell = require('./docker_shell');
const service_env_kept = require('./service_env_kept');
const service_hold = require('./service_hold');
const service_try_again = require('./service_try_again');

// The variables of a program that does not run, changed for its next start: {NAME: value}, null for
// one to take away (service_env_kept.change). The container it slept in has the ones before in it, and
// a machine's door wakes one as it is (agent_service_target): it goes, and the next start makes
// another. A visit meanwhile waits for that (service_hold). One that cannot go leaves everything as it
// was, and is thrown.
async function service_env_store(app, remote, service, changes)
{
    await service_hold(app, service, 'its variables are changed', async function () {
        const before = service_env_kept.change(app, service, changes);
        try {
            for (const instance of (service.image === null) ? [] : service.state.instances) {
                await container_remove(app, remote, docker_container_name(service, instance.slot));
            }
        }
        catch (error) {
            service_env_kept.write(app, service.name, before);
            throw error;
        }

        // What it gave up on before may be what these are for
        service_try_again(app, service);
    });
}

async function container_remove(app, remote, container)
{
    const answer = await docker_shell(app, remote, ['rm', '--force', container]);
    if ((answer.ok === false) && (/no such container/i.test(answer.stderr) === false)) {
        throw new Error(`docker rm failed: ${answer.stderr}`);
    }
}

module.exports = service_env_store;
