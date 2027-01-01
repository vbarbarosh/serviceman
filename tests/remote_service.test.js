const app_apply_config = require('../src/main/src/helpers/app_apply_config');
const app_from_config = require('../src/main/src/helpers/app_from_config');
const assert = require('assert');
const child_process = require('child_process');
const config_from_json = require('../src/main/src/helpers/config_from_json');
const containers_kill = require('./containers_kill');
const docker_api_start = require('./fixtures/docker_api_start');
const fetch_host = require('./fetch_host');
const free_port = require('./free_port');
const fs = require('fs');
const os = require('os');
const path = require('path');
const reap_idle = require('../src/main/src/helpers/reap_idle');
const remote_tags = require('../src/main/src/helpers/remote_tags');
const remotes_update = require('../src/main/src/helpers/remotes_update');
const server_start = require('../src/main/src/helpers/server_start');
const service_ensure_running = require('../src/main/src/helpers/service_ensure_running');
const service_phase = require('../src/main/src/helpers/service_phase');
const service_probe = require('../src/main/src/helpers/service_probe');
const service_stop = require('../src/main/src/helpers/service_stop');
const service_waits_for_remote = require('../src/main/src/helpers/service_waits_for_remote');
const services_held = require('../src/main/src/helpers/services_held');
const test = require('node:test');
const timers = require('timers/promises');
const ws = require('ws');

const AGENT = path.join(__dirname, '..', 'src', 'agent', 'index.js');
const DOCKER_BIN = path.join(__dirname, 'bin', 'docker');
const TOKEN = '0123456789abcdef0123456789abcdef';
const TOKEN2 = 'fedcba9876543210fedcba9876543210';

// Every agent this file spawns keeps its state here — never beside its own file in src/
process.env.SERVICEMAN_AGENT_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'serviceman-agent-'));

test('a docker service on a remote is started over there and answered through the link', async function () {
    const running = await serviceman_start([
        {name: 'whoami', type: 'docker', remote: 'vps1', publish: {host: 'whoami.test', port: 8080}, image: 'demo/whoami', policy: {stop_after_idle: '1s'}},
    ]);
    const service = running.app.service_by_name.whoami;
    try {
        await running.agent_start();
        assert.strictEqual(service_phase(service), 'stopped');
        assert.strictEqual(running.app.remote_by_name.vps1.state.resources.docker, 'docker 28.0.0-fake', 'the agent asked the docker it was given');

        const first = await fetch_host({port: running.port, host: 'whoami.test', path: '/hello'});
        assert.strictEqual(first.status, 200);
        assert.match(first.body, /hello from serviceman-whoami at whoami.test\/hello/);
        assert.strictEqual(service_phase(service), 'running');
        assert.strictEqual(running.app.log_lines.some(v => /\[docker_run\] service=whoami image=demo\/whoami remote=vps1/.test(v)), true);
        assert.strictEqual(running.app.log_lines.some(v => /\[service_start_end_ok\] \d+\.\d{3}s service=whoami instance=1 remote=vps1 upstream=127\.0\.0\.1:\d+ inside=8080/.test(v)), true);
        assert.strictEqual(service.state.instances[0].remote, 'vps1', 'the copy remembers the machine it was reserved on');
        assert.strictEqual(running.app.log_lines.some(v => /\[remote_reserved\] service=whoami instance=1 remote=vps1 of=\["vps1"\]/.test(v)), true);

        service.state.instances[0].last_activity_at = Date.now() - 5000;
        reap_idle(running.app);
        await service.state.stop_promise;
        assert.strictEqual(service_phase(service), 'stopped');

        const again = await fetch_host({port: running.port, host: 'whoami.test', path: '/back'});
        assert.strictEqual(again.status, 200);
        assert.strictEqual(service_phase(service), 'running');
    }
    finally {
        await running.close();
    }
});

test('a service waits for its remote, comes up when the agent dials in, and is out of reach when the link drops', async function () {
    const running = await serviceman_start([
        {name: 'kept', type: 'docker', remote: 'vps1', publish: {host: 'kept.test', port: 8080}, image: 'demo/kept', policy: {start: 'always'}},
    ]);
    const service = running.app.service_by_name.kept;
    const remote = running.app.remote_by_name.vps1;
    try {
        const away = await fetch_host({port: running.port, host: 'kept.test', path: '/'});
        assert.strictEqual(away.status, 502);
        assert.match(away.body, /<h1>kept failed to start<\/h1>\s*<p class="error">kept: vps1 is offline<\/p>/);

        await running.agent_start();
        await wait_until(() => service_phase(service) === 'running');
        const upstream = service.state.instances[0].upstream;
        const started_at = Date.now() - 60000;
        const last_activity_at = Date.now() - 5000;
        service.state.instances[0].started_at = started_at;
        service.state.instances[0].last_activity_at = last_activity_at;

        remote.state.socket.destroy();
        await wait_until(() => remote.state.phase === 'offline');
        assert.strictEqual(service_phase(service), 'lost', 'nobody stopped it; this host simply cannot see it');
        assert.deepStrictEqual(service.state.instances[0].upstream, upstream, 'the last address it answered on is kept');
        assert.strictEqual(running.app.log_lines.some(v => /\[remote_service_lost\] service=kept remote=vps1/.test(v)), true);

        await wait_until(() => remote.state.phase === 'online', 15000);
        await wait_until(() => service_phase(service) === 'running');
        assert.deepStrictEqual(service.state.instances[0].upstream, upstream, 'the container over there was adopted, not started again');
        assert.strictEqual(running.app.log_lines.some(v => /\[service_adopt_ok\] service=kept instance=1 remote=vps1 upstream=/.test(v)), true);
        assert.strictEqual(service.state.instances[0].started_at, started_at, 'the container never stopped, so it is as old as it was');
        assert.strictEqual(service.state.instances[0].last_activity_at, last_activity_at, 'a blink of the link is not a visit: the idle clock goes on');

        const answer = await fetch_host({port: running.port, host: 'kept.test', path: '/still-here'});
        assert.strictEqual(answer.status, 200);
    }
    finally {
        await running.close();
    }
});

// Its machine dials in, after a restart of serviceman say, and an open page asks the service
// before serviceman has looked whether it runs there. Found running, it was taken up a second
// time, with new connections: what it was answering broke off, a 502 to whoever waited for it
test('a service that answers already is not taken up again, and keeps the hour it has been up', async function (t) {
    const running = await serviceman_start([
        {name: 'early', type: 'docker', remote: 'vps1', publish: {host: 'early.test', port: 8080}, image: 'demo/early'},
    ]);
    t.after(running.close);
    await running.agent_start();
    const service = running.app.service_by_name.early;
    const [instance] = service.state.instances;
    assert.strictEqual((await fetch_host({port: running.port, host: 'early.test', path: '/'})).status, 200);

    // The time it came up as the last serviceman wrote it down
    const started_at = Date.now() - 3600000;
    instance.started_before = started_at;
    const answer = fetch_host({port: running.port, host: 'early.test', path: '/slow/1500'});
    await wait_until(() => instance.inflight > 0);
    await service_probe(running.app, service);
    assert.strictEqual((await answer).status, 200);
    assert.deepStrictEqual([instance.phase, instance.started_at, instance.started_before], ['running', started_at, null]);
});

// Its container runs from the first moment, and the program in it listens a second later: said
// to run, it was asked at once, and a visitor saw an error in place of the wait
test('a service on its way up is not said to run because its container is found', async function (t) {
    const running = await serviceman_start([
        {name: 'slow', type: 'docker', remote: 'vps1', publish: {host: 'slow.test', port: 8080}, image: 'demo/slow'},
    ]);
    t.after(running.close);
    await running.agent_start({SERVICEMAN_TEST_BOOT_MS: '1500'});
    const service = running.app.service_by_name.slow;
    const answer = fetch_host({port: running.port, host: 'slow.test', path: '/'});
    await wait_until(() => running.app.log_lines.some(v => /\[agent_call_stdout\] serviceman-slow/.test(v)));
    await service_probe(running.app, service);
    assert.strictEqual(service_phase(service), 'starting');
    assert.deepStrictEqual([(await answer).status, service_phase(service)], [200, 'running']);
});

// Its container runs until the program in it has ended: said to run, it was given the next
// visitor, who saw it break off, in place of the wait for its next start
test('a service on its way down is not said to run because its container is still there', async function (t) {
    const running = await serviceman_start([
        {name: 'slow', type: 'docker', remote: 'vps1', publish: {host: 'slow.test', port: 8080}, image: 'demo/slow'},
    ]);
    t.after(running.close);
    await running.agent_start({SERVICEMAN_TEST_STOP_MS: '1500'});
    const service = running.app.service_by_name.slow;
    assert.strictEqual((await fetch_host({port: running.port, host: 'slow.test', path: '/'})).status, 200);
    const stopped = service_stop(running.app, service, 'the test asked');
    await service_probe(running.app, service);
    assert.strictEqual(service_phase(service), 'stopping');
    const answer = fetch_host({port: running.port, host: 'slow.test', path: '/'});
    await stopped;
    assert.deepStrictEqual([(await answer).status, service_phase(service)], [200, 'running']);
});

// Allowed on two machines, it ran on the first when the second dialled in: that cut what it was
// answering, and its page said that it had just come up
test('another machine of a running service dials in, and the service runs on as it was', async function (t) {
    const running = await serviceman_start([
        {name: 'either', type: 'docker', remotes: ['vps1', 'vps2'], publish: {host: 'either.test', port: 8080}, image: 'demo/either'},
    ], [{name: 'vps1', token: TOKEN}, {name: 'vps2', token: TOKEN2}]);
    t.after(running.close);
    await running.agent_start('vps1', TOKEN);
    const [instance] = running.app.service_by_name.either.state.instances;
    assert.strictEqual((await fetch_host({port: running.port, host: 'either.test', path: '/'})).status, 200);
    const started_at = Date.now() - 3600000;
    instance.started_at = started_at;

    const answer = fetch_host({port: running.port, host: 'either.test', path: '/slow/2500'});
    await running.agent_start('vps2', TOKEN2);
    assert.strictEqual((await answer).status, 200);
    assert.deepStrictEqual([instance.remote, instance.started_at], ['vps1', started_at]);
});

test('a service asks for a tag, and the machine that carries it takes the work', async function () {
    const running = await serviceman_start([
        {name: 'tagged', type: 'docker', remotes: ['#gpu'], publish: {host: 'tagged.test', port: 8080}, image: 'demo/tagged'},
    ], [{name: 'vps1', token: TOKEN, tags: ['eu']}, {name: 'vps2', token: TOKEN2, tags: ['gpu', 'eu']}]);
    const service = running.app.service_by_name.tagged;
    try {
        // The tag names one machine of the two, and nothing runs until that one is there
        assert.strictEqual(service_waits_for_remote(running.app, service), true);
        await running.agent_start('vps1', TOKEN);
        assert.strictEqual(service_waits_for_remote(running.app, service), true, 'the machine that dialled in carries the wrong tag');

        await running.agent_start('vps2', TOKEN2);
        assert.strictEqual(service_waits_for_remote(running.app, service), false);

        const answer = await fetch_host({port: running.port, host: 'tagged.test', path: '/hello'});
        assert.strictEqual(answer.status, 200);
        assert.strictEqual(service.state.instances[0].remote, 'vps2');
        assert.strictEqual(running.app.log_lines.some(v => /\[remote_reserved\] service=tagged instance=1 remote=vps2 of=\["#gpu"\]/.test(v)), true);
    }
    finally {
        await running.close();
    }
});

test('a tag nothing carries yet is allowed, because a machine says what it is when it connects', function () {
    const config = {
        listen: {host: '127.0.0.1', port: 0},
        control: {host: 'serviceman.localhost', port: 0},
        remotes: [{name: 'vps1', token: TOKEN, tags: ['eu']}],
        services: [{name: 'far', type: 'docker', remotes: ['#gpu'], publish: {host: 'far.test', port: 80}, image: 'demo/far'}],
    };
    assert.deepStrictEqual(config_from_json(config, __dirname).services[0].remotes, ['#gpu']);
    config.services[0].remotes = ['#GPU'];
    assert.throws(() => config_from_json(config, __dirname), /services\[0\].remotes: a tag is lowercase letters, digits, - and _/);
});

test('a machine says what it is when it connects, and that is gone with its link', async function () {
    const running = await serviceman_start([
        {name: 'tagged', type: 'docker', remotes: ['#gpu'], publish: {host: 'tagged.test', port: 8080}, image: 'demo/tagged'},
    ], [{name: 'vps1', token: TOKEN, tags: ['eu']}]);
    const service = running.app.service_by_name.tagged;
    const remote = running.app.remote_by_name.vps1;
    try {
        // The config gives it "eu" and nothing else; the machine itself says it has a gpu
        await running.agent_start('vps1', TOKEN, {SERVICEMAN_TAGS: 'gpu'});
        assert.deepStrictEqual(remote_tags(remote), ['eu', 'gpu']);
        assert.strictEqual(service_waits_for_remote(running.app, service), false);
        assert.strictEqual(running.app.log_lines.some(v => /\[remote_online\] remote=vps1 from=127\.0\.0\.1 agent=\S+ tags=\["eu","gpu"\]/.test(v)), true);

        const answer = await fetch_host({port: running.port, host: 'tagged.test', path: '/hello'});
        assert.strictEqual(answer.status, 200);
        assert.strictEqual(service.state.instances[0].remote, 'vps1');

        // The link goes, and with it everything the machine said about itself. What the config
        // gives it stays, because that is the host's word and not the machine's.
        remote.state.socket.destroy();
        await wait_until(() => remote.state.phase === 'offline');
        assert.deepStrictEqual(remote_tags(remote), ['eu']);
        assert.strictEqual(service_waits_for_remote(running.app, service), true);
    }
    finally {
        await running.close();
    }
});

test('a shell opens in a container on a remote, through the link its agent dialled', async function () {
    const socket_path = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'serviceman-api-')), 'docker.sock');
    const api = await docker_api_start(socket_path);
    const running = await serviceman_start([
        {name: 'far', type: 'docker', remote: 'vps1', publish: {host: 'far.test', port: 8080}, image: 'demo/far'},
    ]);
    try {
        // The socket is on the agent's machine, and only the agent can reach it
        await running.agent_start({DOCKER_HOST: `unix://${socket_path}`});
        assert.strictEqual(running.app.remote_by_name.vps1.state.resources.docker_socket, socket_path);
        await fetch_host({port: running.port, host: 'far.test', path: '/'});

        const shell = await shell_talk(running.control_port, 'far', ['whoami\n']);
        assert.deepStrictEqual(shell.notes, ['Container serviceman-far on vps1']);
        assert.match(shell.text, /# serviceman-far \$ /);
        assert.match(shell.text, /whoami/);
        assert.strictEqual(Object.keys(api.state.execs).length, 1);
        assert.strictEqual(api.state.execs.exec1.container, 'serviceman-far');
        assert.strictEqual(api.state.execs.exec1.created.Tty, true);
        assert.ok(api.state.resizes.some(v => /h=30&w=100/.test(v)));
        assert.strictEqual(running.app.log_lines.some(v => /\[shell_begin\] service=far instance=1 container=serviceman-far remote=vps1/.test(v)), true);
    }
    finally {
        api.close();
        await running.close();
    }
});

// The socket is whatever the machine's agent reaches, and what answers there may be no docker
// at all. Its page was read as the exec's JSON in a listener nobody holds, and the throw ended
// the process. Here it would end this test where it stands, past any `finally`: what the test
// started is ended by `after`.
test('a docker socket that answers 200 with no JSON is told to the pane that asked for a shell, and serviceman goes on', async function (t) {
    const socket_path = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'serviceman-api-')), 'docker.sock');
    const api = await docker_api_start(socket_path);
    const running = await serviceman_start([
        {name: 'far', type: 'docker', remote: 'vps1', publish: {host: 'far.test', port: 8080}, image: 'demo/far'},
    ]);
    t.after(async function () {
        api.close();
        await running.close();
    });
    await running.agent_start({DOCKER_HOST: `unix://${socket_path}`});
    await fetch_host({port: running.port, host: 'far.test', path: '/'});

    api.state.exec_page = '<html>not docker</html>';
    const refused = await shell_talk(running.control_port, 'far');
    assert.deepStrictEqual([refused.notes, refused.text], [['Docker: invalid response, HTTP 200'], '']);

    // Asked again once docker answers there, the same door opens the shell
    api.state.exec_page = null;
    const shell = await shell_talk(running.control_port, 'far');
    assert.deepStrictEqual(shell.notes, ['Container serviceman-far on vps1']);
});

test('a container found running by a new serviceman is as old as the last one wrote down', async function () {
    const running = await serviceman_start([
        {name: 'kept', type: 'docker', remote: 'vps1', publish: {host: 'kept.test', port: 8080}, image: 'demo/kept', policy: {start: 'always'}},
    ]);
    const service = running.app.service_by_name.kept;
    try {
        await running.agent_start();
        await wait_until(() => service_phase(service) === 'running');
        // What a serviceman that just started knows of it: nothing running, and the time it
        // came up as the counters file has it
        const started_at = Date.now() - 3600000;
        const instance = service.state.instances[0];
        instance.phase = 'stopped';
        instance.started_at = null;
        instance.started_before = started_at;
        await service_probe(running.app, service);
        assert.strictEqual(instance.phase, 'running');
        assert.strictEqual(instance.started_at, started_at, 'adopted, it keeps the hour it has been up');
        assert.strictEqual(instance.started_before, null, 'the time written down is used once');
    }
    finally {
        await running.close();
    }
});

test('a service that is found running again is not left wearing its last error', async function () {
    const running = await serviceman_start([
        {name: 'whoami', type: 'docker', remote: 'vps1', publish: {host: 'whoami.test', port: 8080}, image: 'demo/whoami'},
    ]);
    const service = running.app.service_by_name.whoami;
    try {
        // Asked for while its machine was away: the answer is an error, and it is remembered
        const cold = await fetch_host({port: running.port, host: 'whoami.test', path: '/'});
        assert.strictEqual(cold.status, 502);
        assert.match(service.state.last_error, /vps1 is offline/);

        // The machine dials in, and what is running there is found again
        await running.agent_start();
        const answer = await fetch_host({port: running.port, host: 'whoami.test', path: '/'});
        assert.strictEqual(answer.status, 200);
        assert.strictEqual(service.state.last_error, null, 'a running service carries no error');
    }
    finally {
        await running.close();
    }
});

// A Stop by hand holds: a service that must always run is started again by nobody but its owner,
// not by a save of its definition, not by its machine dialling in, not by a visit; Start lets it
// go. A save of one that runs carries it on with the new definition.
test('a service stopped by hand stays stopped through a save of its definition, its machine dialling in and a visit, until Start', async function () {
    process.env.SERVICEMAN_STATE_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'serviceman-held-'));
    const definition = {name: 'kept', type: 'docker', remote: 'vps1', publish: {host: 'kept.test', port: 8080}, image: 'demo/kept', policy: {start: 'always'}};
    const running = await serviceman_start([definition]);
    function kept() {
        return running.app.service_by_name.kept;
    }
    const control = {port: running.control_port, host: `serviceman.localhost:${running.control_port}`, headers: {origin: `http://serviceman.localhost:${running.control_port}`}};
    function press(action) {
        return fetch_host(Object.assign({method: 'POST', path: `/api/v1/services/kept/${action}`}, control));
    }
    function save(image) {
        return app_apply_config(running.app, config_from_json({
            listen: {host: '127.0.0.1', port: 0},
            control: {host: 'serviceman.localhost', port: 0},
            remotes: [{name: 'vps1', token: TOKEN}],
            services: [Object.assign({}, definition, {image})],
        }, __dirname));
    }
    try {
        await running.agent_start();
        await wait_until(() => service_phase(kept()) === 'running');
        assert.strictEqual((await press('stop')).status, 202);
        await wait_until(() => service_phase(kept()) === 'stopped');

        // Its command changed: a new definition, and still stopped
        await save('demo/kept:2');
        await timers.setTimeout(300);
        assert.strictEqual(service_phase(kept()), 'stopped', 'a save starts nothing that was stopped');
        assert.strictEqual(kept().image, 'demo/kept:2');

        // Its machine dials in again: still stopped, and the page says why
        const remote = running.app.remote_by_name.vps1;
        remote.state.socket.destroy();
        await wait_until(() => remote.state.phase === 'offline');
        await wait_until(() => running.app.remote_by_name.vps1.state.phase === 'online', 15000);
        await timers.setTimeout(300);
        assert.strictEqual(service_phase(kept()), 'stopped', 'a machine that comes back starts nothing stopped by hand');
        const status = JSON.parse((await fetch_host(Object.assign({path: '/api/v1/status'}, control))).body);
        assert.strictEqual(status.services.find(v => v.name === 'kept').held, true);

        // A visit, a monitor's or an open tab's, does not put it back on: it is told
        const visit = await fetch_host({port: running.port, host: 'kept.test', path: '/'});
        assert.strictEqual(visit.status, 503);
        assert.match(visit.body, /<h1>kept is stopped<\/h1>\s*<p class="error">Stopped by the owner<\/p>/);
        await assert.rejects(socket_asked(running.port, 'kept.test'), /socket hang up|ECONNRESET/);
        assert.strictEqual(service_phase(kept()), 'stopped', 'neither a page nor a socket starts what is always up and was stopped by hand');

        // Start by hand: it runs, and the hold is gone
        assert.strictEqual((await press('start')).status, 202);
        await wait_until(() => service_phase(kept()) === 'running');
        assert.strictEqual(services_held(running.app).has('kept'), false);

        // A save of one that runs: it goes on, with its new definition
        await save('demo/kept:3');
        await wait_until(() => service_phase(kept()) === 'running');
        assert.strictEqual(kept().image, 'demo/kept:3');
    }
    finally {
        await running.close();
        delete process.env.SERVICEMAN_STATE_DIR;
    }
});

// A program with no port answers nothing, yet it runs: a save of its definition finds it running
// and leaves it so, the same process, as old as it was, not started again
test('a program with no port, found running by a save of its definition, keeps its process and the time it came up', async function () {
    const definition = {name: 'quiet', type: 'shell', remote: 'vps1', command: `${process.execPath} -e "setInterval(() => null, 1000)"`, policy: {start: 'always'}};
    const running = await serviceman_start([definition]);
    try {
        await running.agent_start();
        await wait_until(() => service_phase(running.app.service_by_name.quiet) === 'running');
        const before = running.app.service_by_name.quiet.state.instances[0];
        const pid = before.pid;
        const started_at = Date.now() - 3600000;
        before.started_at = started_at;
        const starts = running.app.log_lines.filter(v => /\[service_start_begin\] service=quiet /.test(v)).length;

        await app_apply_config(running.app, config_from_json({
            listen: {host: '127.0.0.1', port: 0},
            control: {host: 'serviceman.localhost', port: 0},
            remotes: [{name: 'vps1', token: TOKEN}],
            services: [Object.assign({}, definition, {command: `${definition.command} --ctx-size 262144`})],
        }, __dirname));
        await timers.setTimeout(300);
        const service = running.app.service_by_name.quiet;
        assert.strictEqual(service_phase(service), 'running');
        assert.strictEqual(running.app.log_lines.filter(v => /\[service_start_begin\] service=quiet /.test(v)).length, starts, 'nothing was started: it was found running');
        assert.ok(running.app.log_lines.some(v => /\[service_adopt_ok\] service=quiet instance=1 remote=vps1 upstream=none/.test(v)));
        assert.strictEqual(service.state.instances[0].pid, pid, 'the same process');
        assert.strictEqual(service.state.instances[0].started_at, started_at, 'as old as it was');
        assert.strictEqual(service.state.instances[0].upstream, null, 'and nothing to send a request to');

        // Its link drops and its agent dials in again, as after a serviceman restart: found
        // running there, and kept
        const remote = running.app.remote_by_name.vps1;
        remote.state.socket.destroy();
        await wait_until(() => remote.state.phase === 'offline');
        await wait_until(() => remote.state.phase === 'online', 15000);
        await wait_until(() => service_phase(service) === 'running');
        await timers.setTimeout(300);
        assert.strictEqual(running.app.log_lines.filter(v => /\[service_start_begin\] service=quiet /.test(v)).length, starts, 'nothing was started when it dialled in');
        assert.strictEqual(service.state.instances[0].pid, pid, 'the same process again');
    }
    finally {
        await service_stop(running.app, running.app.service_by_name.quiet, 'the test is over').catch(() => null);
        await running.close();
    }
});

// A program that ends at once still says why: its last lines come with the word that it ended,
// so its page shows them, a start that failed on its way up too
test('a program that ends at once leaves its last lines on its page', async function () {
    const port = await free_port();
    const running = await serviceman_start([
        {name: 'broken', type: 'shell', remote: 'vps1', publish: {host: 'broken.test', port}, command: 'echo loading bolt.gguf; echo "main: error: unable to load model" >&2; exit 1'},
        {name: 'quick', type: 'shell', remote: 'vps1', command: 'echo "out of memory" >&2; exit 3', policy: {start: 'always', restart: 'never'}},
    ]);
    try {
        await running.agent_start();
        await assert.rejects(service_ensure_running(running.app, running.app.service_by_name.broken), /^Error: broken: exited with code 1 before a response on /);
        await wait_until(() => running.app.service_by_name.broken.state.said.includes('main: error: unable to load model'), 3000);
        assert.ok(running.app.service_by_name.broken.state.said.includes('loading bolt.gguf'), 'what it printed before, too');

        await service_ensure_running(running.app, running.app.service_by_name.quick);
        await wait_until(() => running.app.service_by_name.quick.state.said.includes('out of memory'), 3000);
        assert.strictEqual(running.app.service_by_name.quick.state.said.filter(v => v === 'out of memory').length, 1, 'said once');
    }
    finally {
        await running.close();
    }
});

// Its agent sends each line as it is printed: the wait for its answer, which asks for the last
// lines of a container every three seconds, has none of a program's to ask for
test('a program that takes its time to answer has each of its lines once', async function () {
    const port = await free_port();
    const code = `let n = 0; const timer = setInterval(function () { n++; console.log('tensor ' + n); if (n === 5) { clearInterval(timer); require('http').createServer((req, res) => res.end('up')).listen(${port}, '127.0.0.1'); } }, 800)`;
    const running = await serviceman_start([{name: 'slow', type: 'shell', remote: 'vps1', publish: {host: 'slow.test', port}, command: `node -e "${code}"`}]);
    const slow = running.app.service_by_name.slow;
    try {
        await running.agent_start();
        await service_ensure_running(running.app, slow);
        assert.strictEqual(slow.state.said.some(v => v.startsWith('waiting for 127.0.0.1:')), true, 'the wait was long enough to say so');
        await wait_until(() => slow.state.said.includes('tensor 5'), 3000);
        assert.deepStrictEqual(slow.state.said.filter(v => v.startsWith('tensor')), ['tensor 1', 'tensor 2', 'tensor 3', 'tensor 4', 'tensor 5']);
    }
    finally {
        await service_stop(running.app, slow, 'the test is over').catch(() => null);
        await running.close();
    }
});

test('a machine whose definition changed carries its services again once its agent is back', async function () {
    const service_json = {name: 'whoami', type: 'docker', remote: 'vps1', publish: {host: 'whoami.test', port: 8080}, image: 'demo/whoami'};
    const running = await serviceman_start([service_json]);
    const service = running.app.service_by_name.whoami;
    try {
        await running.agent_start();
        assert.strictEqual((await fetch_host({port: running.port, host: 'whoami.test', path: '/'})).status, 200);
        const was = running.app.remote_by_name.vps1;

        // The entry is another machine's now, by the id one that adds itself has: its link is
        // dropped, the agent dials in again, and the container it carries is found again —
        // reached through the link that is there now, not the one that went
        await app_apply_config(running.app, config_from_json({
            listen: {host: '127.0.0.1', port: 0},
            control: {host: 'serviceman.localhost', port: 0},
            remotes: [{name: 'vps1', machine: 'another-box', token: TOKEN}],
            services: [service_json],
        }, __dirname));
        assert.notStrictEqual(running.app.remote_by_name.vps1, was, 'a changed definition is a new machine object');
        assert.ok(running.app.log_lines.some(v => /\[remote_dropped\] remote=vps1 reason="the definition changed"/.test(v)), 'and the agent was told before the link went');
        await wait_until(() => running.app.remote_by_name.vps1.state.phase === 'online', 15000);
        await wait_until(() => service_phase(service) === 'running', 15000);
        const again = await fetch_host({port: running.port, host: 'whoami.test', path: '/again'});
        assert.strictEqual(again.status, 200, 'the service answers through the new link');
        assert.ok(Object.prototype.hasOwnProperty.call(service.state.instances[0].agent, 'createConnection'), 'and it is reached through the link, never over the network');
    }
    finally {
        await running.close();
    }
});

test('an agent that hears nothing from the host hangs up and dials again by itself', async function () {
    const running = await serviceman_start([]);
    try {
        // A host that says nothing for a second and a half is, to this agent, a link that is
        // not there — a proxy in front can hold a dead one open for as long as it likes. The
        // agent's own beat, which the host would answer, is five seconds away.
        await running.agent_start({SERVICEMAN_HOST_GONE_MS: '1500', SERVICEMAN_BEAT_MS: '5000'});
        const first = running.app.log_lines.filter(v => /\[remote_online\] remote=vps1/.test(v)).length;
        await wait_until(() => running.app.log_lines.some(v => /\[agent_host_quiet\] remote=vps1 silent=\d+\.\d{3}s then="dialling fresh"/.test(v)), 15000);
        await wait_until(() => running.app.log_lines.filter(v => /\[remote_online\] remote=vps1/.test(v)).length > first, 15000);
    }
    finally {
        await running.close();
    }
});

// A title saved took the machine's link down for a second: what runs on it was lost meanwhile, a
// terminal open there ended, and its page said it was not connected
test('a machine given another title or other tags keeps its link, and what runs on it goes on', async function () {
    const service_json = {name: 'whoami', type: 'docker', remote: 'vps1', publish: {host: 'whoami.test', port: 8080}, image: 'demo/whoami'};
    const running = await serviceman_start([service_json]);
    try {
        await running.agent_start();
        assert.strictEqual((await fetch_host({port: running.port, host: 'whoami.test', path: '/'})).status, 200);
        const remote = running.app.remote_by_name.vps1;
        const {socket} = remote.state;

        const applied = await app_apply_config(running.app, config_from_json({
            listen: {host: '127.0.0.1', port: 0},
            control: {host: 'serviceman.localhost', port: 0},
            remotes: [{name: 'vps1', title: 'Kitchen laptop', tags: ['portable'], token: TOKEN}],
            services: [service_json],
        }, __dirname));
        assert.deepStrictEqual(applied.notes, ['machine vps1: title changed', 'machine vps1: tags changed']);
        assert.strictEqual(running.app.remote_by_name.vps1, remote);
        assert.deepStrictEqual([remote.title, remote.tags], ['Kitchen laptop', ['portable']]);
        assert.strictEqual(remote.state.socket, socket, 'the link is the one it was');
        assert.strictEqual(service_phase(running.app.service_by_name.whoami), 'running');
        assert.strictEqual((await fetch_host({port: running.port, host: 'whoami.test', path: '/again'})).status, 200);
        assert.deepStrictEqual(running.app.log_lines.filter(v => /\[(remote_dropped|remote_offline|remote_service_lost)\]/.test(v)), []);
    }
    finally {
        await running.close();
    }
});

test('an agent that hears the host answer its beats keeps the link', async function () {
    const running = await serviceman_start([]);
    try {
        await running.agent_start({SERVICEMAN_HOST_GONE_MS: '1500', SERVICEMAN_BEAT_MS: '200'});
        const remote = running.app.remote_by_name.vps1;
        await wait_until(() => remote.state.phase === 'online');
        // Long enough for the watchdog to have fired twice over, had the host stayed silent
        await new Promise(v => setTimeout(v, 3500));
        assert.strictEqual(remote.state.phase, 'online');
        assert.strictEqual(running.app.log_lines.filter(v => /\[remote_online\] remote=vps1/.test(v)).length, 1, 'one link, held the whole time');
        assert.strictEqual(running.app.log_lines.some(v => /\[agent_host_quiet\]/.test(v)), false);
    }
    finally {
        await running.close();
    }
});

test('a kept-alive tunnel does not collect a timeout listener on every request', async function () {
    const running = await serviceman_start([
        {name: 'whoami', type: 'docker', remote: 'vps1', publish: {host: 'whoami.test', port: 8080}, image: 'demo/whoami'},
    ]);
    const service = running.app.service_by_name.whoami;
    try {
        await running.agent_start();
        for (let i = 0; i < 12; i++) {
            const answer = await fetch_host({port: running.port, host: 'whoami.test', path: `/ask/${i}`});
            assert.strictEqual(answer.status, 200);
        }
        // node arms a request timeout on the socket and disarms it with setTimeout(0, fn); a
        // stream that does not take the listener off again grows one per request
        const held = [];
        const agent = service.state.instances[0].agent;
        for (const list of Object.values(agent.freeSockets).concat(Object.values(agent.sockets))) {
            for (const socket of list) {
                held.push(socket.listenerCount('timeout'));
            }
        }
        assert.ok(held.length > 0, 'the pool kept the stream it used');
        assert.deepStrictEqual(held.filter(v => v > 1), [], `timeout listeners left behind: ${held.join(', ')}`);
    }
    finally {
        await running.close();
    }
});

test('a machine that dials in with an older agent is asked to fetch the one this host serves', async function () {
    const running = await serviceman_start([]);
    try {
        await running.agent_start();
        const remote = running.app.remote_by_name.vps1;
        assert.strictEqual(remote.state.agent_built, null, 'an agent run from the repo carries no build date');

        // An agent that names no build at all is the oldest kind there is, and it is asked too
        await wait_until(() => running.app.log_lines.some(v => /remote_update_asked/.test(v)), 15000);
        assert.match(running.app.log_lines.find(v => /remote_update_asked/.test(v)), /\[remote_update_asked\] remote=vps1 serving=/);

        // This one runs from the repo: no bin/update beside it, and source is never overwritten
        // from a link — it says so, and the page can read the reason back
        await wait_until(() => running.app.log_lines.some(v => /remote_update_refused/.test(v)), 15000);
        assert.match(running.app.log_lines.find(v => /remote_update_refused/.test(v)), /reason="Not a bundled agent: runs from the repository"$/);
        await wait_until(() => remote.state.update_refused !== null, 15000);
        assert.match(remote.state.update_refused, /^Not a bundled agent: /);

        // The machine dials in again, saying it is running something older
        remote.state.socket.destroy();
        await wait_until(() => running.app.remote_by_name.vps1.state.phase === 'offline');
        remote.state.update_asked_at = null;
        const said = [];
        const child = child_process.spawn(process.execPath, [AGENT, '--url', `http://127.0.0.1:${running.control_port}`, '--token', TOKEN, '--docker', DOCKER_BIN], {
            stdio: ['ignore', 'pipe', 'pipe'],
            env: Object.assign({}, process.env, {SERVICEMAN_AGENT_BUILT: '2020-01-01T00:00:00.000Z'}),
        });
        child.stdout.on('data', v => said.push(v.toString('utf8')));
        child.stderr.on('data', v => said.push(v.toString('utf8')));
        running.children.push(child);
        await wait_until(() => running.app.log_lines.some(v => /running=2020-01-01T00:00:00\.000Z serving=/.test(v)), 15000);

        // A machine already connected hears about it too: the same check runs on a clock, and
        // asks again only after a while rather than on every tick
        const asked = running.app.log_lines.filter(v => /remote_update_asked/.test(v)).length;
        remotes_update(running.app);
        assert.strictEqual(running.app.log_lines.filter(v => /remote_update_asked/.test(v)).length, asked, 'it was asked a moment ago');
        running.app.remote_by_name.vps1.state.update_asked_at = Date.now() - 700000;
        remotes_update(running.app);
        assert.strictEqual(running.app.log_lines.filter(v => /remote_update_asked/.test(v)).length, asked + 1, 'and again once that while has passed');
    }
    finally {
        await running.close();
    }
});

test('a program is installed and run on the machine that carries it', async function () {
    const port = await free_port();
    const services = fs.mkdtempSync(path.join(os.tmpdir(), 'serviceman-services-'));
    const running = await serviceman_start([
        {
            name: 'writer',
            type: 'shell',
            remote: 'vps1',
            publish: {host: 'writer.test', port},
            cwd: 'apps/writer',
            lifecycle: {install: `cp ${path.join(__dirname, 'fixtures', 'app_server.js')} server.js`},
            command: `${process.execPath} server.js ${port}`,
        },
    ]);
    const service = running.app.service_by_name.writer;
    try {
        // The agent's own services folder is where a folder written as a relative path lands
        await running.agent_start('vps1', TOKEN, {SERVICEMAN_SERVICES_DIR: services});
        assert.strictEqual(service_phase(service), 'stopped');

        const answer = await fetch_host({port: running.port, host: 'writer.test', path: '/now'});
        assert.strictEqual(answer.status, 200);
        assert.strictEqual(answer.body, 'the app answers /now', 'the answer came back down the link');
        assert.ok(fs.existsSync(path.join(services, 'apps', 'writer', 'server.js')), 'the agent put it under its own services folder');
        assert.ok(fs.existsSync(path.join(services, 'apps', 'writer', '.serviceman-app')), 'and marked the folder');
        assert.ok(running.app.log_lines.some(v => /\[program_step_end_ok\] \d+\.\d{3}s service=writer step=install cwd=/.test(v)));
        assert.ok(running.app.log_lines.some(v => /\[service_start_end_ok\] \d+\.\d{3}s service=writer instance=1 remote=vps1/.test(v)));
        assert.strictEqual(service.state.instances[0].remote, 'vps1');

        // Stopping it is the agent's to do, and the app stops answering over there
        await service_stop(running.app, service, 'the test asked');
        assert.strictEqual(service_phase(service), 'stopped');
        await assert.rejects(fetch_direct(port), 'nothing answers on that port any more');
    }
    finally {
        await running.close();
    }
});

test('a websocket reaches a program on a remote through the link, as a request does', async function () {
    const port = await free_port();
    const running = await serviceman_start([
        {name: 'echo', type: 'shell', remote: 'vps1', publish: {host: 'echo.test', port}, command: `${process.execPath} ${path.join(__dirname, 'fixtures', 'ws_echo_server.js')} ${port}`},
    ]);
    const remote = running.app.remote_by_name.vps1;
    try {
        await running.agent_start();
        const client = new ws.WebSocket(`ws://127.0.0.1:${running.port}/`, {headers: {host: 'echo.test'}});
        const answer = new Promise(function (resolve, reject) {
            client.once('message', v => resolve(String(v)));
            client.once('error', reject);
            client.once('close', () => reject(new Error('closed before an answer')));
        });
        client.once('open', () => client.send('hi'));
        assert.strictEqual(await answer, 'echo hi');
        // The machine's loopback is not this one's: the socket is a stream inside the link, and
        // the link's streams ending, as they do when it drops, takes it with them
        const closed = new Promise(v => client.once('close', v));
        for (const id of Object.keys(remote.state.streams)) {
            remote.state.streams[id].tunnel_gone(new Error('the test cut the link'));
        }
        const went = await Promise.race([closed.then(() => 'closed'), timers.setTimeout(2000, 'open')]);
        client.terminate();
        assert.strictEqual(went, 'closed', 'the websocket went around the link');
    }
    finally {
        // A program outlives its agent; this one goes with the test
        await service_stop(running.app, running.app.service_by_name.echo, 'the test is over').catch(function () {
            // A test that failed before the program started has nothing to stop
        });
        await running.close();
    }
});

// The claim is taken out as the request comes in, before the service is woken: a request held
// while a program starts on another machine goes down the link without it, as the next one does
test('a visitor\'s x-auth-user is dropped from the request that wakes a program on a remote, and from the next', async function () {
    const port = await free_port();
    const program = `require('http').createServer(function (req, res) { res.end('for ' + (req.headers['x-auth-user'] || req.headers['x_auth_user'] || 'nobody')); }).listen(${port}, '127.0.0.1');`;
    const running = await serviceman_start([
        {name: 'notes', type: 'shell', remote: 'vps1', publish: {host: 'notes.test', port}, command: `${process.execPath} -e "${program}"`},
    ]);
    const service = running.app.service_by_name.notes;
    try {
        await running.agent_start();
        assert.strictEqual(service_phase(service), 'stopped');
        const first = await fetch_host({port: running.port, host: 'notes.test', token: null, headers: {'X-Auth-User': 'owner@example.com'}});
        assert.strictEqual(first.status, 200);
        assert.strictEqual(first.body, 'for nobody');
        assert.strictEqual(service.state.instances[0].remote, 'vps1', 'it was started over there by this request');
        const next = await fetch_host({port: running.port, host: 'notes.test', token: null, headers: {'X_Auth_User': 'owner@example.com'}});
        assert.strictEqual(next.body, 'for nobody');
    }
    finally {
        // A program outlives its agent; this one goes with the test
        await service_stop(running.app, service, 'the test is over').catch(function () {
            // A test that failed before the program started has nothing to stop
        });
        await running.close();
    }
});

function fetch_direct(port)
{
    return new Promise(function (resolve, reject) {
        const request = require('http').request({host: '127.0.0.1', port, path: '/', agent: false}, function (answer) {
            answer.resume();
            resolve(answer.statusCode);
        });
        request.on('error', reject);
        request.end();
    });
}


// A web socket asked for at a service's address: there once it is open, thrown when it is refused
function socket_asked(port, host)
{
    const socket = new ws(`ws://127.0.0.1:${port}/`, {headers: {host}});
    return new Promise(function (resolve, reject) {
        socket.once('open', () => resolve(socket));
        socket.once('error', reject);
    });
}

async function serviceman_start(services, remotes)
{
    process.env.SERVICEMAN_TEST_STATE = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'serviceman-')), 'docker.json');
    const config = config_from_json({
        listen: {host: '127.0.0.1', port: 0},
        control: {host: 'serviceman.localhost', port: 0},
        remotes: (remotes === undefined) ? [{name: 'vps1', token: TOKEN}] : remotes,
        services,
    }, __dirname);
    const app = app_from_config(config);
    const servers = await server_start(app);
    const out = {
        app,
        servers,
        port: servers.server.address().port,
        control_port: servers.control.address().port,
        children: [],
        agent_start: async function (name, token, env) {
            const remote = (typeof name === 'string') ? name : 'vps1';
            const secret = (typeof name === 'string') ? token : TOKEN;
            const words = (typeof name === 'string') ? env : name;
            const argv = [AGENT, '--url', `http://127.0.0.1:${out.control_port}`, '--token', secret, '--docker', DOCKER_BIN];
            const child = child_process.spawn(process.execPath, argv, {stdio: ['ignore', 'pipe', 'pipe'], env: Object.assign({}, process.env, words)});
            child.stdout.resume();
            child.stderr.resume();
            out.children.push(child);
            await wait_until(() => app.remote_by_name[remote].state.phase === 'online');
        },
        close: async function () {
            for (const child of out.children) {
                child.kill('SIGKILL');
            }
            for (const remote of app.remotes) {
                if (remote.state.socket !== null) {
                    remote.state.socket.destroy();
                }
            }
            for (const service of app.services) {
                for (const instance of service.state.instances) {
                    instance.agent.destroy();
                }
            }
            servers.server.close();
            servers.control.close();
            servers.server.closeAllConnections();
            servers.control.closeAllConnections();
            containers_kill();
        },
    };
    return out;
}

// One visit to the shell door: what it said, what the container wrote back
function shell_talk(control_port, name, lines)
{
    const ws = require('ws');
    return new Promise(function (resolve) {
        const heard = {notes: [], text: ''};
        const client = new ws.WebSocket(`ws://127.0.0.1:${control_port}/api/v1/shell?service=${encodeURIComponent(name)}&slot=1`, {headers: {authorization: `Bearer ${fetch_host.OWNER_TOKEN}`}});
        client.on('message', function (raw, binary) {
            if (binary) {
                heard.text += raw.toString('utf8');
                return;
            }
            heard.notes.push(JSON.parse(raw.toString('utf8')).text);
            client.send(JSON.stringify({type: 'resize', cols: 100, rows: 30}));
            for (const line of ((lines === undefined) ? [] : lines)) {
                client.send(JSON.stringify({type: 'input', data: line}));
            }
            setTimeout(function () {
                client.close();
            }, 250);
        });
        client.on('error', () => resolve(heard));
        client.on('close', () => resolve(heard));
    });
}

async function wait_until(ready, timeout_ms)
{
    const deadline = Date.now() + ((timeout_ms === undefined) ? 10000 : timeout_ms);
    for (;;) {
        if (ready()) {
            return;
        }
        if (Date.now() >= deadline) {
            throw new Error('the condition never came true');
        }
        await timers.setTimeout(25);
    }
}
