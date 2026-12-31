const assert = require('assert');
const component_drive = require('./component_drive');
const path = require('path');
const test = require('node:test');

const PUBLIC = path.join(__dirname, '..', 'src', 'main', 'public');

async function module_of(name)
{
    return (await import(path.join(PUBLIC, `${name}.js`))).default;
}

// A phone draws a row as a card with no heads over its cells: a name alone on a line would say
// nothing of what it is
test('on a phone, a secret and a database say that they were given to whom they name', async function () {
    for (const name of ['secrets_form', 'database_cell']) {
        const component = await module_of(name);
        assert.match(component.template, /<span class="dt-ph-words[^"]*">given to <\/span>/, name);
    }
});

// The library's by what the door says of each, a service's own by whose it is
test('Secrets names who holds each, and says when no service does', async function () {
    const secrets_form = await module_of('secrets_form');
    const page = {
        global: [{name: 'smtp', length: 16, given_to: ['blog', 'shop']}, {name: 'spare', length: 16, given_to: []}],
        services: [{service: 'shop', name: 'STRIPE_KEY', length: 32}],
        env: [{service: 'notes', name: 'APP_URL', length: 25}],
    };
    const rows = secrets_form.computed.rows.call(page);
    assert.deepStrictEqual(rows.map(v => [v.name, v.users]), [['smtp', 'blog, shop'], ['spare', 'no service'], ['STRIPE_KEY', 'shop'], ['APP_URL', 'notes']]);
});

// A token that reads a repository on GitHub is given to no service, and is no spare one for that
test('Secrets says of a token what it reads on GitHub, and for whom', async function () {
    const secrets_form = await module_of('secrets_form');
    const [row] = secrets_form.computed.rows.call({global: [{name: 'github-you.tools', length: 93, given_to: [], github: ['lab', 'notes']}], services: [], env: []});
    assert.deepStrictEqual([row.users, row.question], ['GitHub, for lab, notes', 'Forget it? Without it GitHub gives no new version of lab, notes from a private repository.']);
});

// Any service could be ticked, and an image given a secret never saw it: only a program is started
// with the command that reads one
test('a new secret is offered to the programs alone', async function (t) {
    const services = [
        {name: 'notes', type: 'shell', remotes: ['laptop'], image: null},
        {name: 'whoami', type: 'docker', remotes: ['laptop'], image: 'traefik/whoami'},
        {name: 'holiday-map', type: 'files', remotes: []},
        {name: 'router', type: 'external', remotes: []},
    ];
    t.mock.method(globalThis, 'fetch', async () => new Response(JSON.stringify({services})));
    const form = component_drive(await module_of('secret_form'), {});
    await form.programs_read();
    assert.deepStrictEqual(form.programs.map(v => v.name), ['notes']);
});
