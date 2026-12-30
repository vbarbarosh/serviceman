const instance_stopped = require('./instance_stopped');
const log_event = require('./log_event');

// A copy found gone: nothing stopped it and nobody said that it ended. The line says when it was
// seen and why; its start and its stop have lines of their own.
function instance_gone(app, service, instance, reason)
{
    if (instance.phase !== 'stopped') {
        log_event(app, 'service_gone', {service: service.name, instance: instance.slot, reason});
    }
    instance_stopped(instance);
}

module.exports = instance_gone;
