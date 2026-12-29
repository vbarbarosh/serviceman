const reason_from_answer = require('../../../helpers/reason_from_answer');
const remote_call = require('./remote_call');

const TIMEOUT_MS = 60000;

// What one docker command printed on a machine, whole, however long: docker_shell keeps the last
// lines of an answer, enough for a reason and not for the JSON of a big compose project. Quiet, for
// what is only looked at. Throws with docker's own reason when it fails.
//
//     await docker_read(app, remote, ['volume', 'inspect', '--format', '{{json .}}', 'notes_db'])
async function docker_read(app, remote, argv)
{
    const answer = await remote_call(app, remote, 'docker', {argv, whole: true}, TIMEOUT_MS);
    if (answer.ok === false) {
        const reason = reason_from_answer(answer);
        throw new Error(`docker on ${remote.name}: ${(reason === null) ? `it ended with ${answer.code}` : reason}`);
    }
    return answer.stdout;
}

module.exports = docker_read;
