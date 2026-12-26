import compose_port_put from './compose_port_put.js';
import compose_port_said from './compose_port_said.js';
import control_call from './control_call.js';

// The names compose looks for in a folder, in its order
const COMPOSE_FILES = ['compose.yaml', 'compose.yml', 'docker-compose.yml', 'docker-compose.yaml'];

// Puts another port in the place of the one a service was told, and starts it again to run with
// it: in its settings, as Save and restart there does, and first, for a docker service kept as a
// folder, in its compose file, which publishes that port. Throws in the words to show.
//
//     service  the service as the status has it
async function service_port_use(service, port)
{
    const config = JSON.parse((await control_call('/api/v1/config', 'GET')).text);
    const entry = config.services.find(v => v.name === service.name);
    if (entry === undefined) {
        throw new Error('it is not in the config any more');
    }
    if ((entry.type === 'docker') && (typeof entry.cwd === 'string')) {
        await compose_write(service.instances[0].remote, entry, port);
    }
    const url = `/api/v1/services/${encodeURIComponent(service.name)}`;
    await control_call(url, 'PUT', {service: Object.assign({}, entry, {publish: Object.assign({}, entry.publish, {port})})});
    await control_call(`${url}/restart`, 'POST');
}

// The port in the compose file of the folder it is kept as, read and saved as Files does it
async function compose_write(remote, entry, port)
{
    const files = `/api/v1/remotes/${encodeURIComponent(remote)}/fs`;
    const folder = await control_call(`${files}?path=${encodeURIComponent(entry.cwd)}`, 'GET');
    const name = COMPOSE_FILES.find(v => folder.items.some(vv => vv.name === v));
    if (name === undefined) {
        throw new Error(`${folder.path} has no compose file any more`);
    }
    const answer = await fetch(`${files}/file${`${folder.path}/${name}`.split('/').map(encodeURIComponent).join('/')}`, {cache: 'no-store'});
    if (answer.ok === false) {
        throw new Error(`its ${name} could not be read`);
    }
    const text = await answer.text();
    if (compose_port_said(text) === port) {
        return;
    }
    const written = compose_port_put(text, entry.publish.port, port);
    if (written === null) {
        throw new Error(`${entry.publish.port} does not stand in one place of its ${name}: write ${port} there, and in its settings`);
    }
    const saved = await fetch(`${files}/upload?dir=${encodeURIComponent(folder.path)}&name=${name}`, {method: 'POST', body: new Blob([written], {type: 'text/plain'})});
    if (saved.ok === false) {
        throw new Error((await saved.json()).error);
    }
}

export default service_port_use;
