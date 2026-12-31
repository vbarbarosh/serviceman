const assert = require('assert');
const test = require('node:test');

// The value the sketch's REST row fills its variable with, as serviceman would give it; a
// database's and a folder's are real, and serviceman's (database_env, folder_env)
test('REST says the value it puts in the app\'s variable', async function () {
    const app_data_value = (await import('../src/main/public/app_data_value.js')).default;
    const program = {name: 'crm', kind: 'program', host: 'crm.localhost'};

    // REST: /_data/ at its address; a page asks its own
    assert.strictEqual(app_data_value({kind: 'rest', keep: 'serviceman'}, program), 'http://crm.localhost/_data/');
    assert.strictEqual(app_data_value({kind: 'rest', keep: 'serviceman'}, {name: 'notes', kind: 'page', host: 'notes.localhost'}), '/_data/');
});

// Two rows never fill one variable unasked: a second database is DATABASE_URL_2
test('a new row takes its variable, or the same name with the first free number', async function () {
    const app_data_env_free = (await import('../src/main/public/app_data_env_free.js')).default;
    assert.strictEqual(app_data_env_free([], 'DATABASE_URL'), 'DATABASE_URL');
    assert.strictEqual(app_data_env_free(['FILES_DIR'], 'DATABASE_URL'), 'DATABASE_URL');
    assert.strictEqual(app_data_env_free(['DATABASE_URL'], 'DATABASE_URL'), 'DATABASE_URL_2');
    assert.strictEqual(app_data_env_free(['DATABASE_URL', 'DATABASE_URL_2'], 'DATABASE_URL'), 'DATABASE_URL_3');
    assert.strictEqual(app_data_env_free(['DATABASE_URL', 'DATABASE_URL_3'], 'DATABASE_URL'), 'DATABASE_URL_2', 'the first free one');
});

// The words an app's kind is said and found by on Services, and what the Data tab tells apart by
test('an app\'s kind in the words of the New service form', async function () {
    const app_kind_of = (await import('../src/main/public/app_kind_of.js')).default;
    assert.strictEqual(app_kind_of({type: 'files', socket: null, app_folder: null}), 'page');
    assert.strictEqual(app_kind_of({type: 'external', socket: '~/agency.sock', app_folder: null}), 'socket');
    assert.strictEqual(app_kind_of({type: 'shell', socket: null, app_folder: '/srv/crm'}), 'app folder');
    assert.strictEqual(app_kind_of({type: 'docker', socket: null, app_folder: null, image: 'nginx'}), 'docker image');
    assert.strictEqual(app_kind_of({type: 'docker', socket: null, app_folder: null, image: null}), 'compose folder', 'a docker service kept as a folder');
    assert.strictEqual(app_kind_of({type: 'shell', socket: null, app_folder: null}), 'program');
    assert.strictEqual(app_kind_of({type: 'external', socket: null, app_folder: null}), 'already running');
    assert.strictEqual(app_kind_of({type: 'other', socket: null, app_folder: null}), 'other');
    const service_kind = (await import('../src/main/public/service_kind.js')).default;
    assert.strictEqual(service_kind({type: 'docker', image: 'nginx'}).word, 'Docker image');
    assert.strictEqual(service_kind({type: 'docker', image: null}).word, 'Compose folder', 'as its row and its header say it');
});
