const service_tail = require('./service_tail');

// What a service that did not start printed on its way up, the newest `most` lines. A program that
// ended has sent them with the word that it did (program_ended); one that runs and gives no answer
// is asked for them, those of this start alone. What never ran has what docker printed instead, and
// the words serviceman said over it.
async function service_start_said(app, service, most)
{
    let tail;

    // Its lines are taken before anything is asked: a start that comes meanwhile empties them
    const said = service.state.said.slice(-most);
    const instance = service.state.instances.find(v => v.phase === 'failed') || service.state.instances[0];
    if (instance.ended_said !== null) {
        return instance.ended_said.slice(-most);
    }
    try {
        tail = await service_tail(app, service, instance, most, Date.now() - instance.began_at);
    }
    catch {
        // Its machine or docker is not answering: what was heard until then is what there is
        return said;
    }
    return ((tail.length > 0) || (instance.pid !== null)) ? tail : said;
}

module.exports = service_start_said;
