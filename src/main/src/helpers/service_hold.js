const doors_tell = require('./doors_tell');
const instance_stop = require('./instance_stop');

// The definitions each hold holds, by its promise
const held_with = new WeakMap();

// Takes every instance of a service out of the run while `work` is done to its folder, and puts
// none of them back: whether it starts again is the caller's to say. Every instance is stopped
// whatever its phase, no restart waits, and a start asked meanwhile, by a request, a restart
// timer or a person, waits for the work to end instead of running a program in a folder that is
// half of two versions. A machine's door, which wakes a service that sleeps by itself, is told first
// that this one is serviceman's to answer for (doors_table).
//
// The work may give the service another definition, and that one another, as a move does that sets its
// new machine and takes it back: each is held for the same work (service_hold.follow), and all of them
// are let go at its end. One left held would be waited for by a visitor of its time for ever, on a
// promise long kept, and nothing else would run.
async function service_hold(app, service, reason, work)
{
    let release = null;
    const held = new Promise(function (resolve) {
        release = resolve;
    });
    service.state.hold_promise = held;
    held_with.set(held, [service]);
    try {
        await doors_tell(app);
        await instances_out(app, service, reason);
        return await work();
    }
    finally {
        for (const item of held_with.get(held)) {
            if (item.state.hold_promise === held) {
                item.state.hold_promise = null;
            }
        }
        release();
        doors_tell(app);
    }
}

// The definition that comes in the place of a held one is held with it
service_hold.follow = function (before, after) {
    const held = before.state.hold_promise;
    if (held !== null) {
        after.state.hold_promise = held;
        held_with.get(held).push(after);
    }
};

// A start on the way is asked to stop, and waited for: it may have started a program after
// the stop came, which the next round stops. A start that has not begun waits for the hold.
async function instances_out(app, service, reason)
{
    for (;;) {
        const waits = [];
        for (const instance of service.state.instances) {
            clearTimeout(instance.restart_timer);
            instance.restart_timer = null;
            if (instance.phase !== 'stopped') {
                waits.push(instance_stop(app, service, instance, reason));
            }
            if (instance.start_under_way) {
                waits.push(instance.start_promise.catch(function () {}));
            }
        }
        if (waits.length === 0) {
            return;
        }
        await Promise.all(waits);
    }
}

module.exports = service_hold;
