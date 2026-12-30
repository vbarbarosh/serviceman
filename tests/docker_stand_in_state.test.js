const assert = require('assert');
const child_process = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const test = require('node:test');

test('the stand-in for docker writes its state again while others read it, and each of them has it whole', function (t) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'serviceman-stand-in-'));
    t.after(() => fs.rmSync(dir, {recursive: true, force: true}));
    const file = path.join(dir, 'docker.json');

    // Every call is written down in it
    function call_one() {
        child_process.execFileSync(path.join(__dirname, 'bin', 'docker'), ['version'], {env: Object.assign({}, process.env, {SERVICEMAN_TEST_STATE: file})});
        return fs.readFileSync(file, 'utf8');
    }
    const before = call_one();
    const fd = fs.openSync(file);
    const after = call_one();
    const read = fs.readFileSync(fd, 'utf8');
    fs.closeSync(fd);
    assert.deepStrictEqual([JSON.parse(before).commands.length, JSON.parse(after).commands.length], [1, 2]);
    assert.strictEqual(read, before, 'one that opened it before the second call reads what was there');
});

test('with no file named for its state the stand-in for docker is no docker, and leaves nothing where it was asked', function (t) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'serviceman-stand-in-'));
    t.after(() => fs.rmSync(dir, {recursive: true, force: true}));
    const env = Object.assign({}, process.env);
    delete env.SERVICEMAN_TEST_STATE;
    const asked = child_process.spawnSync(path.join(__dirname, 'bin', 'docker'), ['version'], {cwd: dir, env, encoding: 'utf8'});
    assert.deepStrictEqual([asked.status, asked.stdout, fs.readdirSync(dir)], [1, '', []]);
    assert.match(asked.stderr, /SERVICEMAN_TEST_STATE names no file/);
});

// One whose program ended at once let its port go, another test's server got it and answered there, and
// a start that had to fail went well
test('a container of the stand-in for docker answers at a port the system hands to nobody who asks for any', function (t) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'serviceman-stand-in-'));
    const env = Object.assign({}, process.env, {SERVICEMAN_TEST_STATE: path.join(dir, 'docker.json')});
    function docker_call(...argv) {
        return child_process.execFileSync(path.join(__dirname, 'bin', 'docker'), argv, {env, encoding: 'utf8'}).trim();
    }
    t.after(function () {
        docker_call('rm', '--force', 'site');
        fs.rmSync(dir, {recursive: true, force: true});
    });
    docker_call('run', '-d', '--name', 'site', '--publish', '127.0.0.1::8080', 'demo/site');
    const port = Number(docker_call('port', 'site', '8080/tcp').split(':')[1]);
    const lowest = Number(fs.readFileSync('/proc/sys/net/ipv4/ip_local_port_range', 'utf8').split(/\s/)[0]);
    assert.ok((port >= 20000) && (port < lowest), `${port} is below ${lowest}`);
});
