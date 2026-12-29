const assert = require('assert');
const service_tail = require('../src/main/src/helpers/service_tail');
const test = require('node:test');

// A container stopped and started again still holds what it wrote in its runs before: the lines of
// one start are asked for by how long ago it began, and each with its time, to be put in order
test('the lines of one start of a container are asked for by its age, and come in the order printed', async function () {
    const remote = remote_make();
    const app = {remote_by_name: {vps1: remote}};
    const service = {name: 'notes', type: 'shell', image: 'node:26-alpine', remotes: ['vps1']};
    const answer = service_tail(app, service, {slot: 1, remote: 'vps1'}, 3, 5321);
    assert.match(asked_of(remote), /"argv":\["logs","--tail","3","--since","5321ms","--timestamps","serviceman-notes"\]/);
    answer_with(remote, {
        ok: true,
        code: 0,
        stdout: '2026-01-02T03:04:05.100000000Z up\n2026-01-02T03:04:05.300000000Z reading the settings',
        stderr: '2026-01-02T03:04:05.200000000Z \n2026-01-02T03:04:05.400000000Z settings.json is missing',
    });
    assert.deepStrictEqual(await answer, ['up', 'reading the settings', 'settings.json is missing'], 'an empty line is none');

    // With no age, every line it holds; one that is not there has none
    const whole = remote_make();
    const none = service_tail({remote_by_name: {vps1: whole}}, service, {slot: 1, remote: 'vps1'}, 3);
    assert.match(asked_of(whole), /"argv":\["logs","--tail","3","--timestamps","serviceman-notes"\]/);
    answer_with(whole, {ok: false, code: 1, stdout: '', stderr: 'Error response from daemon: No such container: serviceman-notes'});
    assert.deepStrictEqual(await none, []);
});

// A machine whose link keeps what is sent on it, and whose one call the test answers
function remote_make()
{
    const sent = [];
    const socket = {destroyed: false, write: function (chunk) {
        sent.push(Buffer.from(chunk));
        return true;
    }};
    return {name: 'vps1', state: {phase: 'online', next_call_id: 0, calls: {}, socket}, sent};
}

function asked_of(remote)
{
    return Buffer.concat(remote.sent).toString('utf8');
}

function answer_with(remote, answer)
{
    remote.state.calls[Object.keys(remote.state.calls)[0]].resolve(answer);
}
