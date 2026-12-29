const docker_shell = require('./docker_shell');

// `.Config.Image` is the name the container was made from; `.Image` is the image itself, which
// stays what it was when the name moves on. The rest is what a program's container is made with and
// its label does not say (program_container_fits): who it runs as, whether its secrets are mounted in
// it (secrets_mounts), and the folder that is, last, since a path may have any character in it
const FORMAT = '{{.State.Running}}|{{.Config.Image}}|{{index .Config.Labels "serviceman.service"}}|{{index .Config.Labels "serviceman.spec"}}|{{.Image}}|{{.Config.User}}|{{range .Mounts}}{{if eq .Destination "/run/serviceman/secrets.tsv"}}secrets{{end}}{{end}}|{{range .Mounts}}{{if eq .Destination "/app"}}{{.Source}}{{end}}{{end}}';

// What docker knows about the container right now; a missing container is a normal answer
async function docker_inspect(app, remote, container_name)
{
    const answer = await docker_shell(app, remote, ['inspect', '--format', FORMAT, container_name]);
    if (answer.ok === false) {
        return {exists: false, running: false, image: null, label: null, spec: null, image_id: null, user: null, has_secrets: false, folder: null};
    }
    const parts = answer.stdout.split('|');
    return {
        exists: true,
        running: parts[0] === 'true',
        image: parts[1] || null,
        label: parts[2] || null,
        spec: parts[3] || null,
        image_id: (parts[4] || '').trim() || null,
        user: parts[5] || null,
        has_secrets: (parts[6] === 'secrets'),
        folder: parts.slice(7).join('|').trim() || null,
    };
}

module.exports = docker_inspect;
