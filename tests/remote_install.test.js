const assert = require('assert');
const child_process = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const test = require('node:test');

const PUBLIC = path.join(__dirname, '..', 'src', 'main', 'public');
const TOKEN = '0123456789abcdef0123456789abcdef';

// A machine's Install, by its own computed parts: the ways it may dial, named as the page names
// them, the one command with its root half, and each other way's commands, written with what is
// in the field and the machine's token; a socket file's commands reach serviceman through it
test('a machine\'s Install writes the one command and each other way with its address and token', async function () {
    const remote_install = (await import(path.join(PUBLIC, 'remote_install.js'))).default;

    const http = self_of(remote_install, {port: 8081, socket: null});
    assert.deepStrictEqual(http.doors.map(v => [v.label, v.mark, v.hint]), [['address', 'http://tail1234.ts.net:8081', 'this serviceman, as gpu-box reaches it']]);
    http.typed = 'https://serviceman.example.com';
    assert.strictEqual(http.install_text, `curl -fsSL https://serviceman.example.com/api/v1/install.sh | sh -s -- --token ${TOKEN}`);
    http.root_half = true;
    assert.strictEqual(http.install_text, `curl -fsSL https://serviceman.example.com/api/v1/install.sh | sh -s -- --token ${TOKEN} --root`);
    assert.strictEqual(http.fetch_text, 'mkdir -p ~/serviceman-agent && curl -fsSL https://serviceman.example.com/api/v1/agent.js -o ~/serviceman-agent/agent.js');
    assert.strictEqual(http.run_text, `SERVICEMAN_LOG_DIR=~/serviceman-agent/logs node ~/serviceman-agent/agent.js --url https://serviceman.example.com --token ${TOKEN}`);
    assert.strictEqual(http.take_text, 'ssh gpu-box mkdir -p serviceman-agent && scp ~/Downloads/serviceman-agent.js gpu-box:serviceman-agent/agent.js');
    assert.strictEqual(http.docker_text, `docker run -d --name serviceman-agent --restart always --network host -v /var/run/docker.sock:/var/run/docker.sock -v /:/host:ro -e SERVICEMAN_DIR=/host -e SERVICEMAN_URL=https://serviceman.example.com -e SERVICEMAN_TOKEN=${TOKEN} serviceman-agent`);
    assert.deepStrictEqual([http.WAYS.map(v => v.label), http.FACTS.length], [['No node', 'By hand', 'Docker', 'The file'], 3]);

    const both = self_of(remote_install, {port: 8081, socket: '/run/serviceman/control.sock'});
    assert.deepStrictEqual(both.doors.map(v => v.label), ['address', 'socket file']);
    both.door_pick(both.doors[1]);
    assert.strictEqual(both.typed, '/run/serviceman/control.sock');
    assert.strictEqual(both.install_text, `curl -fsSL --unix-socket /run/serviceman/control.sock http://localhost/api/v1/install.sh | sh -s -- --token ${TOKEN} --url unix:///run/serviceman/control.sock`);
    assert.strictEqual(both.fetch_text, 'mkdir -p ~/serviceman-agent && curl -fsSL --unix-socket /run/serviceman/control.sock http://localhost/api/v1/agent.js -o ~/serviceman-agent/agent.js');
    assert.match(both.docker_text, / -v \/run\/serviceman\/control\.sock:\/run\/serviceman\/control\.sock -e SERVICEMAN_URL=unix:\/\/\/run\/serviceman\/control\.sock /);

    const none = self_of(remote_install, {port: null, socket: null});
    assert.deepStrictEqual([none.doors, none.door], [[], null]);
});

// "Then the command above" was a step with no command: a person on a machine with no node was
// left to work out which one
test('each step of each other way gives its own command, or the file itself', async function () {
    const remote_install = (await import(path.join(PUBLIC, 'remote_install.js'))).default;
    const ways = [...remote_install.template.matchAll(/<ol v-[^>]* class="ins-steps">([\s\S]*?)<\/ol>/g)].map(v => [...v[1].matchAll(/<li>([\s\S]*?)<\/li>/g)].map(vv => vv[1]));
    const given = ways.map(v => v.map(vv => (vv.match(/<snip :text="(\w+)"/) || vv.match(/<a class="button" href="([^"]+)" download>/) || [null, null])[1]));
    assert.deepStrictEqual(given, [['node_text', 'install_text'], ['fetch_text', 'run_text'], ['image_text', 'docker_text'], ['/api/v1/agent.js', 'take_text', 'run_text']]);
});

// node's file is made for one processor, and a machine is asked for its own
test('the command that puts node there fetches the one for the processor of that machine', async function (t) {
    const remote_install = (await import(path.join(PUBLIC, 'remote_install.js'))).default;
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'serviceman-no-node-'));
    t.after(() => fs.rmSync(dir, {recursive: true, force: true}));
    for (const [machine, arch] of [['x86_64', 'x64'], ['aarch64', 'arm64']]) {
        const stand_ins = {uname: `echo ${machine}`, curl: `echo "$@" > ${dir}/asked`, tar: `echo "$@" > ${dir}/taken`};
        for (const [name, body] of Object.entries(stand_ins)) {
            fs.writeFileSync(path.join(dir, name), `#!/bin/sh\n${body}\n`, {mode: 0o755});
        }
        child_process.execFileSync('sh', ['-c', self_of(remote_install, {port: 8081, socket: null}).node_text], {env: {HOME: dir, PATH: `${dir}:/usr/bin:/bin`}});
        assert.match(fs.readFileSync(path.join(dir, 'asked'), 'utf8'), new RegExp(`^-fsSL https://nodejs\\.org/dist/(v24\\.\\d+\\.\\d+)/node-\\1-linux-${arch}\\.tar\\.xz\\n$`));
        assert.match(fs.readFileSync(path.join(dir, 'taken'), 'utf8'), new RegExp(`^-xJ -C ${dir}/bin --strip-components=2 node-v24\\.\\d+\\.\\d+-linux-${arch}/bin/node\\n$`));
    }
});

// The tab for gpu-box, never dialled in, its token read from the config, as the page gives it
// `control`, serviceman named on its tailnet; its computed parts read as Vue reads them
function self_of(component, control)
{
    const props = {view: {name: 'gpu-box', phase: 'offline'}, control, tailnet: 'tail1234.ts.net'};
    const self = Object.assign({}, component.methods, component.data.call(props), props, {token: TOKEN});
    for (const [key, computed] of Object.entries(component.computed)) {
        Object.defineProperty(self, key, {get: () => computed.call(self)});
    }
    return self;
}
