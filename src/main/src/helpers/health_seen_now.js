// What the last look heard (problems_check), less what is over since: a copy that stopped or came
// up after the look is not the one it asked, and one whose machine went has no way to it.
//
//     out   {checked_at, items: Map(key => {state, text, detail})}, as app.health_seen is
function health_seen_now(app)
{
    const {checked_at, items} = app.health_seen;
    const left = new Map(items);
    for (const service of app.services) {
        for (const instance of service.state.instances) {
            const remote = (instance.remote === null) ? null : app.remote_by_name[instance.remote];
            const away = (remote !== null) && ((remote === undefined) || (remote.state.phase !== 'online'));
            if (away || (instance.phase !== 'running') || (instance.started_at > checked_at)) {
                left.delete(`service:${service.name}:${instance.slot}`);
            }
        }
    }
    return {checked_at, items: left};
}

module.exports = health_seen_now;
