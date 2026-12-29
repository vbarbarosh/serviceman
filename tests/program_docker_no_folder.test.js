const agent_program_docker_start = require('../src/agent/src/agent_program_docker_start');
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const test = require('node:test');

test('a program in an image that names no folder runs in the agent\'s services folder, as one on the machine itself does', async function (t) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'serviceman-no-folder-'));
    process.env.SERVICEMAN_AGENT_DIR = dir;
    t.after(function () {
        delete process.env.SERVICEMAN_AGENT_DIR;
        fs.rmSync(dir, {recursive: true, force: true});
    });

    // In docker's place a program that prints the line it was given
    const params = {service: 'bare', container: 'serviceman-bare', spec: 'abc', image: 'node:26-alpine', command: 'npx serve'};
    const lines = [];
    for (const cwd of [null, undefined, 'bare.07c20748', '/srv/bare']) {
        lines.push((await agent_program_docker_start({docker: '/bin/echo'}, Object.assign({cwd}, params))).stdout);
    }
    const services = path.join(dir, 'services');
    const folders = lines.map(v => /--volume (\S+):\/app --workdir \/app /.exec(v)[1]);
    assert.deepStrictEqual(folders, [services, services, path.join(services, 'bare.07c20748'), '/srv/bare']);
    assert.ok(fs.statSync(services).isDirectory(), 'made for it: docker would make one of root\'s in its place');
});
