const assert = require('assert');
const docker_argv_complete = require('../src/helpers/docker_argv_complete');
const image_name_complete = require('../src/helpers/image_name_complete');
const program_docker_argv = require('../src/helpers/program_docker_argv');
const program_line_argv = require('../src/helpers/program_line_argv');
const test = require('node:test');

const DOCKER = {command: 'docker', name: 'docker', rootless: null};
const PODMAN = {command: 'podman', name: 'podman', rootless: true};
const PODMAN_OF_ROOT = {command: 'podman', name: 'podman', rootless: false};
const OWN = `${process.getuid()}:${process.getgid()}`;

test('a program gets the same container from docker and from podman, but for its user\'s map and its image\'s whole name', function () {
    assert.strictEqual(container_line_make(DOCKER), `run -d --init --name serviceman-notes --label serviceman.service=notes --label serviceman.spec=abc --volume /home/user/notes:/app --workdir /app --user ${OWN} --env HOME=/app --publish 127.0.0.1::8080 --env PORT=8080 node:26-alpine /bin/sh -c bin/run`);
    assert.strictEqual(container_line_make(undefined), container_line_make(DOCKER), 'docker is what runs it when nobody says');
    assert.strictEqual(container_line_make(PODMAN), container_line_make(DOCKER).replace(' --user ', ' --userns=keep-id --user ').replace(' node:', ' docker.io/library/node:'));
    assert.strictEqual(container_line_make(PODMAN_OF_ROOT), container_line_make(DOCKER).replace(' node:', ' docker.io/library/node:'), 'root\'s podman maps nobody, as docker');
});

test('a set-up line runs in the same way on each engine, by its command', function () {
    assert.strictEqual(setup_line_make(DOCKER), `docker run --rm --volume /home/user/notes:/app --workdir /app --user ${OWN} --env HOME=/app --env PORT=8080 node:26-alpine /bin/sh -c bin/configure`);
    assert.strictEqual(setup_line_make(undefined), setup_line_make(DOCKER));
    assert.strictEqual(setup_line_make(PODMAN), `podman run --rm --volume /home/user/notes:/app --workdir /app --userns=keep-id --user ${OWN} --env HOME=/app --env PORT=8080 docker.io/library/node:26-alpine /bin/sh -c bin/configure`);
    assert.deepStrictEqual(program_line_argv('bin/configure', '/home/user/notes', null, {}, PODMAN, null, null), ['/bin/sh', '-c', 'bin/configure'], 'and on the machine itself without an image');
});

test('a user the service names is mapped on a rootless podman, and root is not: it is the machine\'s user already', function () {
    for (const user of ['node:node', '1000', '472:472', 'rooted']) {
        assert.ok(container_line_make(PODMAN, user).includes(` --userns=keep-id --user ${user} `), container_line_make(PODMAN, user));
        assert.strictEqual(container_line_make(DOCKER, user).includes('--userns'), false);
    }
    for (const user of ['root', 'root:root', '0', '0:0']) {
        assert.ok(container_line_make(PODMAN, user).includes(` --user ${user} `));
        assert.strictEqual(container_line_make(PODMAN, user).includes('--userns'), false);
    }
});

test('an image goes to podman by its whole name, and to docker as it is written', function () {
    const id = 'a'.repeat(64);
    const names = [
        ['node', 'docker.io/library/node'],
        ['node:26-alpine', 'docker.io/library/node:26-alpine'],
        [`node@sha256:${id}`, `docker.io/library/node@sha256:${id}`],
        ['grafana/grafana', 'docker.io/grafana/grafana'],
        ['grafana/grafana:12.0.0', 'docker.io/grafana/grafana:12.0.0'],
        ['docker.io/library/node:26', 'docker.io/library/node:26'],
        ['ghcr.io/example/app:1', 'ghcr.io/example/app:1'],
        ['registry:5000/app', 'registry:5000/app'],
        ['localhost/app:dev', 'localhost/app:dev'],
        [id, id],
        [`sha256:${id}`, `sha256:${id}`],
    ];
    for (const [image, whole] of names) {
        assert.strictEqual(image_name_complete(image, PODMAN), whole);
        assert.strictEqual(image_name_complete(image, DOCKER), image);
        assert.strictEqual(image_name_complete(image, undefined), image);
    }
});

test('a pull and an image inspect name the image podman\'s way, a stop passes over a container that is gone, and no other line is touched', function () {
    assert.deepStrictEqual(docker_argv_complete(['pull', 'node:26-alpine'], PODMAN), ['pull', 'docker.io/library/node:26-alpine']);
    assert.deepStrictEqual(docker_argv_complete(['image', 'inspect', '--format', '{{.Id}}', 'grafana/grafana'], PODMAN), ['image', 'inspect', '--format', '{{.Id}}', 'docker.io/grafana/grafana']);
    assert.deepStrictEqual(docker_argv_complete(['stop', '--timeout', '10', 'serviceman-notes'], PODMAN), ['stop', '--ignore', '--timeout', '10', 'serviceman-notes']);
    for (const argv of [['start', 'serviceman-notes'], ['inspect', 'serviceman-notes'], ['image', 'prune'], ['compose', '--project-directory', '/home/user/shop', 'pull']]) {
        assert.deepStrictEqual(docker_argv_complete(argv, PODMAN), argv);
    }
    for (const argv of [['pull', 'node:26-alpine'], ['stop', '--timeout', '10', 'serviceman-notes']]) {
        assert.deepStrictEqual(docker_argv_complete(argv, DOCKER), argv);
    }
});

function container_line_make(engine, user)
{
    return program_docker_argv({
        container: 'serviceman-notes',
        service: 'notes',
        spec: 'abc',
        dir: '/home/user/notes',
        image: 'node:26-alpine',
        user: (user === undefined) ? null : user,
        command: 'bin/run',
        env: {PORT: 8080},
        port: 8080,
        volumes: [],
        engine,
    }).join(' ');
}

function setup_line_make(engine)
{
    return program_line_argv('bin/configure', '/home/user/notes', 'node:26-alpine', {PORT: 8080}, engine, null, null).join(' ');
}
