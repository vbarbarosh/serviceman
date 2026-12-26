const service_phase = require('./service_phase');

// Running, or on its way to: starting, out of reach on a machine that is away, or waiting to
// be started again after it stopped by itself
function is_service_up(service)
{
    return ['running', 'starting', 'lost'].includes(service_phase(service)) || service.state.instances.some(v => (v.restart_timer !== null) && (v.restart_timer !== undefined));
}

module.exports = is_service_up;
