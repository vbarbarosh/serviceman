const service_compose_folder = require('./service_compose_folder');

// Every container serviceman creates is named after its service; extra instances count from 2.
// A folder's is named by compose, and known once a start or a probe found it there: null till
// then.
function docker_container_name(service, slot)
{
    if (service_compose_folder(service) !== null) {
        const instance = (service.state === undefined) ? undefined : service.state.instances.find(v => v.slot === slot);
        return ((instance === undefined) || (instance.container === undefined)) ? null : instance.container;
    }
    if (slot === 1) {
        return `serviceman-${service.name}`;
    }
    return `serviceman-${service.name}-${slot}`;
}

module.exports = docker_container_name;
