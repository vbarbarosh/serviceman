const is_held_off = require('./is_held_off');
const service_ensure_running = require('./service_ensure_running');

// A visitor's way to start a service; throws for one that is off until its Start is pressed
async function service_wake(app, service)
{
    if (is_held_off(app, service)) {
        throw new Error(`${service.name} is stopped`);
    }
    return await service_ensure_running(app, service);
}

module.exports = service_wake;
