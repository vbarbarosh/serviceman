const database_env = require('./database_env');
const database_up = require('./database_up');
const docker_folder_argv = require('./docker_folder_argv');
const docker_folder_env_from_picked = require('./docker_folder_env_from_picked');
const docker_folder_marks = require('./docker_folder_marks');
const docker_folder_override_refusal = require('./docker_folder_override_refusal');
const docker_shell = require('./docker_shell');
const log_event = require('./log_event');
const path = require('path');
const remote_disk = require('./remote_disk');
const remote_file_read = require('./remote_file_read');
const service_said = require('./service_said');
const stream = require('stream');

// The databases a docker service kept as a folder picked in its Data tab, written into the
// folder before its `docker compose up -d`, as a person would write them there: their variables
// in serviceman's block of `env` (docker_folder_env_from_picked), and a compose.override.yaml,
// which compose reads beside compose.yaml by itself, giving the service that publishes its port
// that env and the databases' network. The network is there: a container is given only a server
// of its own machine (database_url), and database_up made the network with it, as an image's
// start counts on. compose.yaml is never touched, and `docker compose up -d` typed in the
// folder afterwards makes the same container. No picks: the block goes, and serviceman's own
// override with it. A compose.override.yaml of the person's own is never written over: a start
// with a pick stops there, saying so.
async function docker_folder_databases_put(app, remote, service)
{
    const picked = database_env(app, remote, service, true);
    const names = Object.keys(picked);
    const disk = remote_disk(app, remote);
    const override_file = path.posix.join(service.cwd, 'compose.override.yaml');
    const override = await remote_file_read(app, remote, override_file);
    const refused = docker_folder_override_refusal(override, service.cwd, remote.name);
    if ((names.length > 0) && (refused !== null)) {
        throw new Error(refused);
    }
    const env_before = await remote_file_read(app, remote, path.posix.join(service.cwd, 'env'));
    const env_was = (env_before === null) ? '' : env_before;
    const env_now = docker_folder_env_from_picked(env_was, picked);
    if (env_now !== env_was) {
        await text_write(disk, service.cwd, 'env', env_now);
    }
    // serviceman's own goes before compose is asked: one naming a service compose.yaml no
    // longer has would make compose refuse the folder
    if ((override !== null) && (refused === null)) {
        await disk.remove(override_file);
    }
    if (names.length === 0) {
        return;
    }
    const publisher = await publisher_of(app, remote, service);
    await text_write(disk, service.cwd, 'compose.override.yaml', override_text(publisher));
    log_event(app, 'docker_folder_databases_put', {service: service.name, cwd: service.cwd, remote: remote.name, env: names, compose_service: publisher});
    service_said(app, {service: service.name, text: `${names.join(', ')} written into env, and compose.override.yaml puts ${publisher} on ${database_up.NETWORK}`});
}

// The service of the folder that publishes the service's port, as compose itself reads the
// folder: `docker compose config --format json` gives each service its ports in their long form,
// {target, published, host_ip}. Asked quietly: the config it prints holds what env holds.
async function publisher_of(app, remote, service)
{
    const answer = await docker_shell(app, remote, docker_folder_argv(service, ['config', '--format', 'json']));
    if (answer.ok === false) {
        throw new Error(`docker compose config in ${service.cwd} failed: ${answer.stderr.trim()}`);
    }
    let config;
    try {
        config = JSON.parse(answer.stdout);
    }
    catch {
        throw new Error(`docker compose config in ${service.cwd} printed what is no JSON`);
    }
    const services = ((config === null) || (typeof config.services !== 'object') || (config.services === null)) ? {} : config.services;
    for (const name of Object.keys(services)) {
        const ports = Array.isArray(services[name].ports) ? services[name].ports : [];
        if (ports.some(v => Number(v.target) === Number(service.port))) {
            return name;
        }
    }
    throw new Error(`docker compose in ${service.cwd} has no service that publishes port ${service.port}, to give its databases to`);
}

// What compose reads over compose.yaml: the env serviceman wrote, and the databases' network
// beside the folder's own, which a service with no networks of its own is on as `default`
function override_text(publisher)
{
    return [
        docker_folder_marks.override,
        'services:',
        `  ${JSON.stringify(publisher)}:`,
        '    env_file: env',
        '    networks:',
        '      - default',
        `      - ${database_up.NETWORK}`,
        'networks:',
        `  ${database_up.NETWORK}:`,
        '    external: true',
        '',
    ].join('\n');
}

// A file of the folder written whole, as the File Manager writes one: over the one there as
// itself, its permissions kept
function text_write(disk, dir, name, text)
{
    return disk.write(dir, name, stream.Readable.from([Buffer.from(text, 'utf8')]));
}

module.exports = docker_folder_databases_put;
