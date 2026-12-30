const doors_tell = require('./doors_tell');
const services_held = require('./services_held');

// A service held stopped by hand, or let go (services_held), and the machines' doors told: a door wakes
// what sleeps by itself, and one that is off until its Start is not its to wake (doors_table)
function service_held_set(app, service, held)
{
    services_held.set(app, service.name, held);
    doors_tell(app);
}

module.exports = service_held_set;
