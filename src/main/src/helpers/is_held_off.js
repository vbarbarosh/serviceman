const service_phase = require('./service_phase');
const services_held = require('./services_held');

// Whether a service stays off until its Start is pressed: one that is always up and was stopped
// by hand (services_held). A visit, a monitor's or an open tab's, would put it back on a second
// later. One that starts at the first request wakes on a visit, stopped by hand or not.
function is_held_off(app, service)
{
    return (service.policy.start === 'always') && (service_phase(service) !== 'running') && services_held(app).has(service.name);
}

module.exports = is_held_off;
