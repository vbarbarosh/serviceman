const program_env = require('./program_env');
const program_install = require('./program_install');
const remote_call = require('./remote_call');
const remote_disk = require('./remote_disk');
const secrets_deliver = require('./secrets_deliver');

// Ten minutes, as an install: bin/configure may fetch everything an app needs, and bin/build
// build it
const CONFIGURE_TIMEOUT_MS = 600000;

// An app folder made ready to run on its machine: once a new version is in it (service_replace), and
// once it came from another machine (service_move), whose own builds may not run on this one.
//
// The install line when the app has one, which marks the folder as installed: the line the
// New service form gives an app folder runs bin/configure, then bin/build, for those it holds.
// An app with no line, or with bin/configure alone as the form gave it before, gets those
// steps here instead, for the ones its new version brings.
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
        await program_install(app, remote, service, true);
        steps = (service.lifecycle.install === 'bin/configure') ? steps.filter(v => v === 'build') : [];
    }
    for (const step of steps) {
        const secrets = await secrets_deliver(app, remote, service);
        const answer = await remote_call(app, remote, 'program_step', {service: service.name, cwd: folder, line: `bin/${step}`, env: program_env(service), image: service.image, user: service.user, secrets}, CONFIGURE_TIMEOUT_MS);
        if (answer.ok === false) {
            throw new Error(`${service.name}: bin/${step} failed — ${answer.stderr}`);
        }
    }
}

module.exports = app_folder_setup;
