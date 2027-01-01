const assert = require('assert');
const free_port = require('./free_port');
const fs = require('fs');
const path = require('path');
const story_rig = require('./stories/story_rig');
const test = require('node:test');

const TOKENS = {laptop: 'a'.repeat(32), vps1: 'b'.repeat(32)};

const COMPOSE = `services:
  web:
    image: demo/shop
    ports:
      - "127.0.0.1::8080"
    env_file: env
    volumes:
      - ./data:/data
      - db:/var/lib/db
volumes:
  db: {}
`;

// What its containers write goes with its owners and modes, as docker reads it; the rest of its
// folder as its agent's own user, a private env private there too
test('a docker service kept as a folder moves with its folder, its data and its volumes', async function (t) {
    const world = await world_start(t);
    const {rig, laptop, vps1} = world;
    const [folder, there] = [laptop, vps1].map(v => path.join(v.dir, 'services', 'shop'));
    fs.mkdirSync(path.join(folder, 'data', 'private'), {recursive: true});
    fs.writeFileSync(path.join(folder, 'compose.yaml'), COMPOSE);
    fs.writeFileSync(path.join(folder, 'env'), 'TZ=UTC\n', {mode: 0o600});
    fs.writeFileSync(path.join(folder, 'data', 'private', 'orders'), 'order 1041', {mode: 0o640});
    fs.chmodSync(path.join(folder, 'data', 'private'), 0o700);
    const service = {name: 'shop', type: 'docker', remote: 'laptop', cwd: folder, publish: {host: 'shop.localhost', port: 8080}};
    await made(rig, service);
    assert.strictEqual((await rig.visit('shop.localhost', '/')).status, 200);
    fs.writeFileSync(path.join(volume_dir(laptop, 'shop_db'), 'rows'), 'rows');

    const plan = (await rig.call('GET', '/api/v1/services/shop/move?to=vps1')).body;
    assert.deepStrictEqual(plan.stops, []);
    assert.deepStrictEqual(plan.things.map(v => [v.kind, v.way, v.path || v.volume, v.to]), [['folder', 'files', folder, there], ['mount', 'box', `${folder}/data`, `${there}/data`], ['volume', 'box', 'shop_db', 'shop_db']]);

    const ended = await moved(rig, 'shop', {to: 'vps1'});
    assert.deepStrictEqual([ended.ok, ended.reason], [true, ''], rig.lines.slice(-40).join('\n'));
    assert.strictEqual((await rig.visit('shop.localhost', '/')).status, 200);
    assert.strictEqual(fs.statSync(path.join(there, 'env')).mode & 0o777, 0o600);
    assert.strictEqual(fs.statSync(path.join(there, 'data', 'private')).mode & 0o777, 0o700);
    assert.strictEqual(fs.readFileSync(path.join(there, 'data', 'private', 'orders'), 'utf8'), 'order 1041');
    assert.strictEqual(fs.readFileSync(path.join(volume_dir(vps1, 'shop_db'), 'rows'), 'utf8'), 'rows');
    assert.strictEqual(docker_of(vps1).volumes.shop_db.labels['com.docker.compose.project'], 'shop', 'compose takes it for its own');
    assert.deepStrictEqual(JSON.parse(fs.readFileSync(rig.config_path, 'utf8')).services, [Object.assign({}, service, {remote: 'vps1', cwd: there})]);

    // Its container stays on the laptop, stopped, and docker there starts it no more by itself
    assert.deepStrictEqual(Object.values(docker_of(laptop).containers).map(v => [v.running, v.restart]), [[false, 'no']]);
    const deleted = await rig.call('POST', '/api/v1/services/shop/move/left', {machine: 'laptop', delete: true});
    assert.deepStrictEqual([deleted.status, deleted.body.left], [200, []], JSON.stringify(deleted.body));
    assert.deepStrictEqual([docker_of(laptop).containers, docker_of(laptop).volumes, fs.existsSync(folder)], [{}, {}, false]);
});

test('a docker image moves with the paths it keeps and its named volume, and its image is there before it is stopped', async function (t) {
    const world = await world_start(t);
    const {rig, laptop, vps1} = world;
    await made(rig, {name: 'box', type: 'docker', remote: 'laptop', image: 'example/box', publish: {host: 'box.localhost', port: 80}, volumes: [':/var/lib/box', 'box_media:/media']});
    const first = await rig.visit('box.localhost', '/');
    assert.strictEqual(first.status, 200, `${first.body}\n${rig.lines.slice(-20).join('\n')}`);
    fs.writeFileSync(path.join(laptop.dir, 'data', 'box', 'var-lib-box', 'box.db'), 'rows');
    fs.mkdirSync(volume_dir(laptop, 'box_media'), {recursive: true});
    fs.writeFileSync(laptop.docker, JSON.stringify(Object.assign(docker_of(laptop), {volumes: {box_media: {labels: {}}}})));
    fs.writeFileSync(path.join(volume_dir(laptop, 'box_media'), 'film'), 'film');

    const ended = await moved(rig, 'box', {to: 'vps1'});
    assert.deepStrictEqual([ended.ok, ended.reason], [true, ''], rig.lines.slice(-40).join('\n'));
    assert.strictEqual(fs.readFileSync(path.join(vps1.dir, 'data', 'box', 'var-lib-box', 'box.db'), 'utf8'), 'rows');
    assert.strictEqual(fs.readFileSync(path.join(volume_dir(vps1, 'box_media'), 'film'), 'utf8'), 'film');
    const asked = rig.lines.filter(v => /\[service_stop_begin\] service=box|argv="pull example\/box"/.test(v)).map(v => (/stop_begin/.test(v) ? 'stop' : 'pull'));
    assert.deepStrictEqual([asked[0], asked.lastIndexOf('pull') < asked.indexOf('stop')], ['pull', true], asked.join(' '));
    assert.strictEqual((await rig.visit('box.localhost', '/')).status, 200);
});

// An image takes minutes on its way to the other machine, and its service is up and answers meanwhile.
// The move said nothing of how far it was, and one who ended it there waited for the whole image
test('how far the image of a move is shows while the service runs, and a move ended there ends at once', async function (t) {
    const world = await world_start(t);
    const {rig, laptop, vps1} = world;
    await made(rig, {name: 'shop', type: 'docker', remote: 'laptop', image: 'example/slow-held', publish: {host: 'shop.localhost', port: 80}});
    fs.writeFileSync(`${laptop.docker}.let`, '');
    assert.strictEqual((await rig.visit('shop.localhost', '/')).status, 200);

    assert.strictEqual((await rig.call('POST', '/api/v1/services/shop/move', {to: 'vps1'})).status, 200);
    await rig.until(async function () {
        const {copy} = await service_of(rig, 'shop');
        return (copy !== null) && (copy.ratio > 0.7);
    }, 'its image is half way there');
    const seen = await service_of(rig, 'shop');
    assert.deepStrictEqual([seen.phase, seen.doing, seen.progress], ['running', null, null], 'it stands as it did');
    assert.deepStrictEqual([seen.copy.title, seen.copy.unit, seen.copy.files, seen.copy.files_done, seen.copy.bytes_done], ['Pulling example/slow-held to vps1', 'layer', 2, 1, 115000000]);
    const {going} = seen.move;
    assert.deepStrictEqual([going.step, going.steps, going.stopped], ['images', ['images', 'stopping', 'setting', 'starting'], false]);
    assert.ok((going.step_ms > 0) && (going.step_ms < 60000), String(going.step_ms));

    assert.strictEqual((await rig.call('DELETE', '/api/v1/services/shop/move')).status, 200);
    await rig.until(async () => (await service_of(rig, 'shop')).move.ended !== null, 'the move ends');
    const after = await service_of(rig, 'shop');
    assert.deepStrictEqual([after.move.ended.ok, after.move.ended.reason, after.phase, after.copy], [false, 'it was stopped by hand', 'running', null]);
    assert.strictEqual(docker_of(vps1).pulled, undefined, 'its image is still on its way');

    assert.deepStrictEqual([after.doing, after.progress], [null, null]);
    assert.ok(after.said.every(v => (/a1b2c3d4e5f6/.test(v) === false)), after.said.join(' | '));

    // Moved again meanwhile, it waits for the download that is half way, and has its numbers
    assert.strictEqual((await rig.call('POST', '/api/v1/services/shop/move', {to: 'vps1'})).status, 200);
    await rig.until(async () => (await service_of(rig, 'shop')).copy !== null, 'its image is on its way');
    assert.strictEqual((await service_of(rig, 'shop')).copy.bytes_done, 115000000);
    fs.writeFileSync(`${vps1.docker}.let`, '');
    await rig.until(async () => (await service_of(rig, 'shop')).move.ended !== null, 'the move ends');
    const last = await service_of(rig, 'shop');
    assert.deepStrictEqual([last.move.ended.ok, last.phase, last.copy], [true, 'running', null], rig.lines.slice(-20).join('\n'));
    assert.deepStrictEqual(docker_of(vps1).pulled, ['example/slow-held'], 'it was fetched once');
});

// A picked database stays with its server. A program finds it through a forward on its new machine;
// a container has a 127.0.0.1 of its own, where none listens, and would come up without its data
test('a program moves away from its database and reaches it through a forward; a container does not move', async function (t) {
    const {rig} = await world_start(t);
    fs.writeFileSync(path.join(rig.dir, 'state', 'databases.json'), JSON.stringify({servers: [{name: 'mysql-1', engine: 'mysql', version: '8.4', remote: 'laptop', port: 33061, phase: 'up', users: {shop: {user: 'shop', password: 'p'}}}]}));
    const databases = [{server: 'mysql-1', database: 'shop', env: 'DATABASE_URL'}];
    await made(rig, {name: 'admin', type: 'docker', remote: 'laptop', image: 'demo/admin', publish: {host: 'admin.localhost', port: 80}, databases});
    const held = (await rig.call('GET', '/api/v1/services/admin/move?to=vps1')).body;
    assert.deepStrictEqual(held.stops, ['it reads the database shop of mysql-1, which stays on laptop, and a container on vps1 cannot reach it there: make the database on vps1, and pick that one in its Data tab first']);

    const says = 'require(\'http\').createServer((req, res) => res.end(process.env.DATABASE_URL)).listen(Number(process.env.PORT), \'127.0.0.1\')';
    await made(rig, {name: 'shop', type: 'shell', remote: 'laptop', argv: [process.execPath, '-e', says], publish: {host: 'shop.localhost', port: await free_port()}, databases});
    assert.strictEqual((await rig.visit('shop.localhost', '/')).body, 'mysql://shop:p@127.0.0.1:33061/shop');
    const plan = (await rig.call('GET', '/api/v1/services/shop/move?to=vps1')).body;
    assert.deepStrictEqual(plan.stops, []);
    assert.ok(plan.stays.includes('its database shop stays in mysql-1 on laptop, and vps1 reaches it through a forward made with the move'), plan.stays.join('; '));
    assert.strictEqual((await moved(rig, 'shop', {to: 'vps1'})).ok, true);
    const [forward] = JSON.parse(fs.readFileSync(rig.config_path, 'utf8')).forwards;
    assert.deepStrictEqual([forward.label, forward.database, forward.from, forward.to.remote], ['mysql-1 → vps1', 'mysql-1', {remote: 'laptop', port: 33061}, 'vps1']);
    assert.strictEqual((await rig.visit('shop.localhost', '/')).body, `mysql://shop:p@127.0.0.1:${forward.to.port}/shop`);
});

// compose tells its projects apart by their name alone, the folder's: up here would take the
// containers of the one that runs there for its own
test('a compose folder does not move to a machine where another project has its name', async function (t) {
    const world = await world_start(t);
    const {rig, laptop, vps1} = world;
    const folder = path.join(laptop.dir, 'services', 'shop');
    fs.mkdirSync(folder, {recursive: true});
    fs.writeFileSync(path.join(folder, 'compose.yaml'), COMPOSE);
    fs.writeFileSync(path.join(folder, 'env'), '');
    await made(rig, {name: 'shop', type: 'docker', remote: 'laptop', cwd: folder, publish: {host: 'shop.localhost', port: 8080}});
    fs.writeFileSync(vps1.docker, JSON.stringify({containers: {'shop-web-1': {running: false, pid: null, image: 'demo/other', project: 'shop', project_dir: '/opt/shop'}}, volumes: {}}));
    const plan = (await rig.call('GET', '/api/v1/services/shop/move?to=vps1')).body;
    assert.deepStrictEqual(plan.stops, ['a compose project named shop is on vps1 already, in /opt/shop, and compose would take its containers for shop\'s: take it down there, or give this one a name of its own in its compose file']);
});

// Its folder would be the whole home, everything else there copied along and, later, deleted with it
test('a compose file right in the home of the agent\'s user does not move', async function (t) {
    const world = await world_start(t);
    const {rig, laptop} = world;
    const home = path.dirname(laptop.dir);
    fs.writeFileSync(path.join(home, 'compose.yaml'), COMPOSE);
    fs.writeFileSync(path.join(home, 'env'), '');
    await made(rig, {name: 'all', type: 'docker', remote: 'laptop', cwd: home, publish: {host: 'all.localhost', port: 8080}});
    const plan = (await rig.call('GET', '/api/v1/services/all/move?to=vps1')).body;
    assert.deepStrictEqual(plan.stops, [`its compose file is in ${home}, which holds more than all: put it into a folder of its own first`]);
});

// Weeks later the laptop runs another project of that name, from another folder: down in the old
// one would end it, for compose knows them by the name alone
test('what a compose folder left is not deleted while another project of its name is there', async function (t) {
    const world = await world_start(t);
    const {rig, laptop} = world;
    const folder = path.join(laptop.dir, 'services', 'shop');
    fs.mkdirSync(folder, {recursive: true});
    fs.writeFileSync(path.join(folder, 'compose.yaml'), COMPOSE);
    fs.writeFileSync(path.join(folder, 'env'), '');
    await made(rig, {name: 'shop', type: 'docker', remote: 'laptop', cwd: folder, publish: {host: 'shop.localhost', port: 8080}});
    assert.strictEqual((await moved(rig, 'shop', {to: 'vps1'})).ok, true);
    const state = docker_of(laptop);
    state.containers['shop-web-9'] = {running: true, pid: null, image: 'demo/other', project: 'shop', project_dir: '/opt/shop'};
    fs.writeFileSync(laptop.docker, JSON.stringify(state));
    const refused = await rig.call('POST', '/api/v1/services/shop/move/left', {machine: 'laptop', delete: true});
    assert.deepStrictEqual([refused.status, refused.body.error], [409, 'another compose project named shop is on laptop, in /opt/shop, and docker compose down would end it too: delete what shop left there by hand']);
    assert.strictEqual(fs.existsSync(folder), true);
});

test('a volume of another\'s name is not written into', async function (t) {
    const world = await world_start(t);
    const {rig, laptop, vps1} = world;
    const image = {name: 'box', type: 'docker', remote: 'laptop', image: 'demo/box', publish: {host: 'box.localhost', port: 80}, volumes: ['box_media:/media']};
    fs.writeFileSync(laptop.docker, JSON.stringify({containers: {}, volumes: {box_media: {labels: {}}}}));
    fs.mkdirSync(volume_dir(laptop, 'box_media'), {recursive: true});
    await made(rig, image);
    fs.writeFileSync(vps1.docker, JSON.stringify({containers: {}, volumes: {box_media: {labels: {}}}}));
    fs.mkdirSync(volume_dir(vps1, 'box_media'), {recursive: true});
    const plan = (await rig.call('GET', '/api/v1/services/box/move?to=vps1')).body;
    assert.deepStrictEqual(plan.stops, ['a docker volume named box_media is on vps1 already, and nothing says that it is box\'s: take it away there, or rename it']);
});

// A container of the stand-in is a process of this computer: with nobody to end it, it runs there
// until the computer is restarted
test('the containers of every machine end with the test that ran them', async function (t) {
    let until;

    const pids = [];
    await t.test('a container on each machine', async function (t) {
        const {rig, laptop, vps1} = await world_start(t);
        until = rig.until;
        for (const [name, remote, machine] of [['box', 'laptop', laptop], ['blog', 'vps1', vps1]]) {
            await made(rig, {name, type: 'docker', remote, image: `example/${name}`, publish: {host: `${name}.localhost`, port: 80}});
            assert.strictEqual((await rig.visit(`${name}.localhost`, '/')).status, 200);
            pids.push(docker_of(machine).containers[`serviceman-${name}`].pid);
        }
    });
    assert.ok((pids.length === 2) && pids.every(v => Number.isInteger(v)), JSON.stringify(pids));
    await until(() => pids.every(v => is_ended(v)), 'both containers end');
});

// serviceman with a laptop and a VPS, docker on each a stand-in of its own
async function world_start(t)
{
    const rig = await story_rig(t, {
        listen: {host: '127.0.0.1', port: 0},
        control: {host: 'serviceman.localhost', port: 0},
        remotes: Object.keys(TOKENS).map(v => ({name: v, token: TOKENS[v]})),
        services: [],
    });
    const out = {rig};
    for (const name of Object.keys(TOKENS)) {
        const docker = path.join(rig.dir, `docker-${name}.json`);
        out[name] = Object.assign(rig.machine_start({token: TOKENS[name], env: {SERVICEMAN_TEST_STATE: docker}}), {docker});
    }
    await rig.until(async () => (await rig.call('GET', '/api/v1/status')).body.remotes.every(v => v.phase === 'online'), 'both machines dial in');
    return out;
}

async function made(rig, service)
{
    const answer = await rig.call('POST', '/api/v1/services', {service});
    assert.strictEqual(answer.status, 200, JSON.stringify(answer.body));
}

async function moved(rig, name, asked)
{
    const begun = await rig.call('POST', `/api/v1/services/${name}/move`, asked);
    assert.strictEqual(begun.status, 200, JSON.stringify(begun.body));
    let ended = null;
    await rig.until(async function () {
        ended = (await rig.call('GET', '/api/v1/status')).body.services.find(v => v.name === name).move.ended;
        return ended !== null;
    }, 'the move ends');
    return ended;
}

async function service_of(rig, name)
{
    return (await rig.call('GET', '/api/v1/status')).body.services.find(v => v.name === name);
}

function docker_of(machine)
{
    return JSON.parse(fs.readFileSync(machine.docker, 'utf8'));
}

function volume_dir(machine, name)
{
    return path.join(`${machine.docker}.volumes`, name);
}

// True when `pid` has ended: gone, or a zombie nobody has waited for yet
function is_ended(pid)
{
    let text;
    try {
        text = fs.readFileSync(`/proc/${pid}/stat`, 'utf8');
    }
    catch {
        return true;
    }
    return text.slice(text.lastIndexOf(')') + 2).startsWith('Z');
}
