const agent_env_file = require('../src/agent/src/agent_env_file');
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const secrets_env = require('../src/helpers/secrets_env');
const secrets_mounts = require('../src/helpers/secrets_mounts');
const test = require('node:test');

const SECRETS = {tsv: '/srv/agent/secrets/notes.tsv', script: '/srv/agent/secrets/bin/secrets'};

// The agent's folder for one test, and its secrets/ in it
function agent_folder(t)
{
    const agent_dir = fs.mkdtempSync(path.join(os.tmpdir(), 'serviceman-env-file-'));
    process.env.SERVICEMAN_AGENT_DIR = agent_dir;
    t.after(function () {
        delete process.env.SERVICEMAN_AGENT_DIR;
        fs.rmSync(agent_dir, {recursive: true, force: true});
    });
    return path.join(agent_dir, 'secrets');
}

test('the variables kept for an app are in a file of the machine\'s own user while the command that takes them runs, and in none after', async function (t) {
    const dir = agent_folder(t);
    const env_kept = {APP_TOKEN: 'a "b" \'c\' $HOME \\n #1 ', APP_URL: 'https://example.com/?a=1&b=2', EMPTY: ''};
    let seen = null;

    async function work(secrets) {
        seen = {secrets, mode: fs.statSync(secrets.env_file).mode & 0o777, text: fs.readFileSync(secrets.env_file, 'utf8')};
        return {ok: true};
    }
    assert.deepStrictEqual(await agent_env_file({secrets: SECRETS, env_kept}, work), {ok: true});
    assert.deepStrictEqual([seen.mode, seen.text], [0o600, 'APP_TOKEN=a "b" \'c\' $HOME \\n #1 \nAPP_URL=https://example.com/?a=1&b=2\nEMPTY=\n']);
    assert.deepStrictEqual(seen.secrets, {...SECRETS, env_file: seen.secrets.env_file});
    assert.strictEqual(path.dirname(seen.secrets.env_file), dir);
    assert.deepStrictEqual(fs.readdirSync(dir), []);

    // One that fails leaves none either, and two at once have a file each
    await assert.rejects(agent_env_file({secrets: null, env_kept}, async function () {
        throw new Error('docker is gone');
    }), /docker is gone/);
    const files = await Promise.all([1, 2].map(() => agent_env_file({secrets: null, env_kept}, async v => v.env_file)));
    assert.notStrictEqual(files[0], files[1]);
    assert.deepStrictEqual(fs.readdirSync(dir), []);
});

test('with no variables kept there is no file, and the secrets go on as they were', async function (t) {
    const dir = agent_folder(t);
    for (const env_kept of [undefined, {}]) {
        assert.strictEqual(await agent_env_file({secrets: SECRETS, env_kept}, async v => v), SECRETS);
        assert.strictEqual(await agent_env_file({secrets: null, env_kept}, async v => v), null);
    }
    assert.strictEqual(fs.existsSync(dir), false);
});

test('a file of variables an agent was stopped over goes as the next one starts, and the secrets stay', function (t) {
    const dir = agent_folder(t);
    agent_env_file.sweep();
    assert.strictEqual(fs.existsSync(dir), false);
    fs.mkdirSync(path.join(dir, 'bin'), {recursive: true});
    for (const name of ['0b6c.env', 'notes.tsv', path.join('bin', 'secrets')]) {
        fs.writeFileSync(path.join(dir, name), 'x');
    }
    agent_env_file.sweep();
    assert.deepStrictEqual(fs.readdirSync(dir).sort(), ['bin', 'notes.tsv']);
    assert.deepStrictEqual(fs.readdirSync(path.join(dir, 'bin')), ['secrets']);
});

test('docker is told of the file of variables beside the secrets, or alone; a program with variables alone finds no secrets command', function () {
    const mounts = ['--volume', `${SECRETS.tsv}:/run/serviceman/secrets.tsv:ro`, '--volume', `${SECRETS.script}:/usr/local/bin/secrets:ro`];
    const env_file = '/srv/agent/secrets/0b6c.env';
    assert.deepStrictEqual([undefined, null, {env_file}, SECRETS, {...SECRETS, env_file}].map(v => secrets_mounts(v)), [[], [], ['--env-file', env_file], mounts, mounts.concat('--env-file', env_file)]);
    assert.deepStrictEqual([undefined, null, {env_file}].map(v => secrets_env(v)), [{}, {}, {}]);
    assert.strictEqual(secrets_env(SECRETS).SERVICEMAN_SECRETS, SECRETS.tsv);
});
