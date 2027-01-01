const format_duration_ms = require('../../../helpers/format_duration_ms');

// Holds the promise of one call until the agent answers it, or until the wait is over. The call
// keeps what it asked and when, so a machine whose answers stop coming can be seen to
// (remote_unanswered); a wait that runs out says so through `timed_out`, when given.
//
// A line of what the call runs there begins its wait again (remote_call_wait.heard): a pull of a fat
// image over a slow link is given up once it is silent, however long it takes.
function remote_call_wait(remote, id, timeout_ms, method, timed_out, service)
{
    return new Promise(function (resolve, reject) {
        function give_up() {
            delete remote.state.calls[id];
            reject(new Error(`remote ${remote.name} did not answer within ${format_duration_ms(timeout_ms)}`));
            if (timed_out !== undefined) {
                timed_out();
            }
        }

        function wait() {
            clearTimeout(call.timer);
            call.timer = setTimeout(give_up, timeout_ms);
            call.timer.unref();
        }

        const call = {resolve, reject, timer: null, wait, service, method: (method === undefined) ? null : method, at: Date.now()};
        remote.state.calls[id] = call;
        wait();
    });
}

// A line the machine said of what it runs for this service
remote_call_wait.heard = function (remote, service) {
    for (const call of Object.values(remote.state.calls)) {
        if (call.service === service) {
            call.wait();
        }
    }
};

module.exports = remote_call_wait;
