const agent_addresses = require('./agent_addresses');
const agent_can = require('./agent_can');
const agent_cdi_dirs = require('./agent_cdi_dirs');
const agent_dir = require('./agent_dir');
const agent_disk = require('./agent_disk');
const agent_docker_socket = require('./agent_docker_socket');
const agent_doors_state = require('./agent_doors_state');
const agent_engine_read = require('./agent_engine_read');
const agent_logline_read = require('./agent_logline_read');
const agent_os = require('./agent_os');
const agent_peer_serve = require('./agent_peer_serve');
const agent_services_dir = require('./agent_services_dir');
const agent_shell = require('./agent_shell');
const agent_tailnet = require('./agent_tailnet');
const crypto = require('crypto');
const docker_socket_path = require('../../helpers/docker_socket_path');
const fs = require('fs');
const nvidia_lacks = require('../../helpers/nvidia_lacks');
const os = require('os');
const program_devices = require('../../helpers/program_devices');
const timers = require('timers/promises');

// A docker that does not answer in this is a docker that is not there for the hello: the host
// gives a link ten seconds to say hello, and a hung daemon must not keep the machine off it
const DOCKER_SAY_MS = 4000;

// What the machine is: said once, when the link opens
async function agent_resources(options)
{
    const cpus = os.cpus();
    const disk = await agent_disk(options.dir);
    const [docker, tailnet] = await Promise.all([
        docker_facts_read(options),
        agent_tailnet(options),
    ]);
    const can = await agent_can(options);

    // The beats look at the devices anew by it (agent_stats): the engine itself is not asked in each
    options.engine_said = (docker.engine === null) ? null : Object.assign({cdi_dirs: docker.cdi_dirs}, docker.engine);
    return {
        hostname: os.hostname(),
        // Who the agent is on that machine: whose desktop session it can reach, whose shell a
        // terminal opens, and the name a sudoers line has to carry
        user: os.userInfo().username,
        os: agent_os(),
        platform: `${os.type()} ${os.release()}`,
        arch: os.arch(),
        node: process.version,
        cpu: {
            count: cpus.length,
            model: (cpus.length === 0) ? 'unknown' : cpus[0].model.trim(),
        },
        mem: {total: os.totalmem()},
        disk,
        // Its container engine by name and version, `docker 28.0.0` or `podman 4.9.3`; null
        // without one, or with one that does not answer
        docker: docker.text,
        // The host reaches this socket through the link when it wants a shell in a container
        docker_socket: docker.socket,
        // What the host has to know of the engine beside that, {name, rootless, init}
        // (agent_engine_read); null with `docker`
        engine: docker.engine,
        // What of the machine itself a program in an image can be given here, {'/dev/kvm': 'open'}, or
        // 'closed' where it is there and does not open to one; no key for a device the machine lacks,
        // but for its video card, `gpu`, which is 'none' then
        devices: program_devices.here(options.engine_said),
        // The nodes of that card, by which a container is given it, and how each stands
        gpu_nodes: program_devices.gpu_nodes_read(options.engine_said),
        // What its NVIDIA card lacks to be open: '' for nothing, null for no such card
        nvidia_lacks: nvidia_lacks(options.engine_said),
        // What this agent can be asked for, by name. The host reads the list before asking:
        // a feature not named here is one this agent predates, and it is not asked.
        can,
        // Where this agent lives. What a service keeps is a folder under it, and the host has
        // to write that path into a `docker run` line it builds here.
        dir: agent_dir(),
        // Where what it installs lives, the app folders sent to it as a zip among them: a page
        // that sends one writes its files there
        services: agent_services_dir(),
        // Where other machines see this one: what Logline binds this machine's token to
        addresses: agent_addresses(),
        // Its name and address on the tailnet, {name, ip}, or null off one: shown beside the
        // name serviceman gives it
        tailnet,
        // What it was last told about Logline, so the host tells it only what changed. The
        // token is named by its hash: it is not the host's to read back.
        logline: logline_said(),
        // Which door table it serves from, so the host sends one only when it differs, and
        // where its peers reach it
        doors: {version: (agent_doors_state.table === null) ? null : agent_doors_state.table.version, peer: agent_peer_serve.where()},
    };
}

// The container engine of this machine, as the hello says it: {text, socket, engine}, and the folders it
// reads CDI files in (agent_cdi_dirs)
async function docker_facts_read(options)
{
    const out = {text: null, socket: docker_socket_path({}, process.env), engine: null, cdi_dirs: null};
    const engine = await Promise.race([agent_engine_read(options), timers.setTimeout(DOCKER_SAY_MS, null, {ref: false})]);
    if ((engine === null) || ((engine.name === 'podman') && (engine.rootless === null))) {
        return out;
    }

    // Asked beside its version: one after the other, a docker that hangs would outlast the link's wait
    const cdi_dirs = agent_cdi_dirs(engine, DOCKER_SAY_MS);
    if (engine.name === 'podman') {
        // Its socket is there once somebody turned it on, and only then is it the host's to dial
        const socket = await agent_docker_socket(options);
        out.socket = fs.existsSync(socket) ? socket : null;
        out.text = `podman ${engine.version}`;
    }
    else {
        const version = await agent_shell([engine.command, 'version', '--format', '{{.Server.Version}}'], {timeout: DOCKER_SAY_MS});
        if (version.ok === false) {
            return out;
        }
        out.text = `docker ${version.stdout}`;
    }
    out.cdi_dirs = await cdi_dirs;
    out.engine = {name: engine.name, rootless: engine.rootless, init: engine.init};
    return out;
}

// null when the file cannot be read: the host then tells it afresh, and the telling says why
// it fails
function logline_said()
{
    let kept;
    try {
        kept = agent_logline_read();
    }
    catch {
        return null;
    }
    return {
        logs: kept.logs,
        endpoint: kept.endpoint,
        token_sha: (kept.token === null) ? null : crypto.createHash('sha256').update(kept.token).digest('hex'),
        floor: kept.floor,
        dirs: kept.dirs,
    };
}

module.exports = agent_resources;
