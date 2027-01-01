const program_env = require('./program_env');
const program_install = require('./program_install');
const remote_call = require('./remote_call');
const remote_disk = require('./remote_disk');
const secrets_deliver = require('./secrets_deliver');
const service_said = require('./service_said');
const service_with_env_kept = require('./service_with_env_kept');

// Ten minutes, as an install: bin/configure may fetch everything an app needs, and bin/build
// build it
const CONFIGURE_TIMEOUT_MS = 600000;
// How many of the last lines of a step that failed go with its error
const SAID_LINES = 40;

// An app folder made ready to run on its machine: once a new version is in it (service_replace), and
// once it came from another machine (service_move), whose own builds may not run on this one.
//
// The install line when the app has one, which marks the folder as installed: the line the
// New service form gives an app folder runs bin/configure, then bin/build, for those it holds.
// An app with no line, or with bin/configure alone as the form gave it before, gets those
// steps here instead, for the ones its new version brings.
//
// A step that fails throws with what it is and what it printed:
//
//     error.step   'configure' or 'build'; an install line that runs both is 'configure'
//     error.said   its last lines, 40 at most
async function app_folder_setup(app, remote, service, folder)
{
    // A docker service's folder is made ready by its compose.yaml; its bin/ is its own
    if (service.type === 'docker') {
        return;
    }
    const disk = remote_disk(app, remote);
    const bin = await disk.list(`${folder}/bin`).catch(() => ({items: []}));
    let steps = ['configure', 'build'].filter(v => bin.items.some(vv => vv.name === v));
    if (service.lifecycle.install !== null) {
        await step_run(service, install_step(service, steps), () => program_install(app, remote, service, true));
        steps = (service.lifecycle.install === 'bin/configure') ? steps.filter(v => v === 'build') : [];
    }
    for (const step of steps) {
        await step_run(service, step, () => bin_run(app, remote, service, folder, step));
    }
}

async function bin_run(app, remote, service, folder, step)
{
    const secrets = await secrets_deliver(app, remote, service);
    const laid = service_with_env_kept(app, remote, service);
    const answer = await remote_call(app, remote, 'program_step', {service: service.name, cwd: folder, line: `bin/${step}`, env: program_env(laid), env_kept: laid.env_kept, image: service.image, user: service.user, secrets}, CONFIGURE_TIMEOUT_MS);
    if (answer.ok === false) {
        throw new Error(`${service.name}: bin/${step} failed: ${answer.stderr || `code ${answer.code}`}`);
    }
}

// One step, its name and its lines put on what it throws. Every line it prints is said as it is
// printed, and is here before the answer that it failed.
async function step_run(service, step, run)
{
    const from = service.state.said_count;
    try {
        await run();
    }
    catch (error) {
        throw Object.assign(error, {step, said: service_said.since(service, from, SAID_LINES)});
    }
}

// What the install line does there: 'build' for a line that runs bin/build in a folder with no
// bin/configure, 'configure' for any other
function install_step(service, steps)
{
    return ((steps.includes('configure') === false) && steps.includes('build') && service.lifecycle.install.includes('bin/build')) ? 'build' : 'configure';
}

module.exports = app_folder_setup;
