import format_ms from './format_ms.js';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

// The facts of the Machine card's first block, System: what every agent says of its machine with each
// beat, as machine_facts_of has its own. How its devices stand for apps is beside them (device_fact_of).
//
//     view    the machine as the status has it, its `machine` not null
//     now     the time now, in ms
function machine_system_facts_of(view, now)
{
    const machine = view.machine;
    const out = [{label: 'System', value: (machine.os || machine.platform), more: []}];
    if (machine.os) {
        out.push({label: 'Kernel', value: `${machine.platform} · ${machine.arch}`, more: []});
    }
    else {
        out.push({label: 'Arch', value: machine.arch, more: []});
    }

    // What moves is said of a machine that is here: one away is up no more
    if (view.phase === 'online') {
        if (machine.uptime_ms !== null) {
            out.push({label: 'Up', value: `${format_ms(machine.uptime_ms)}, since ${day_of(now - machine.uptime_ms)}`, more: []});
        }
        if (machine.temperature) {
            out.push({label: 'Temperature', value: `${machine.temperature.c}°C`, more: [machine.temperature.of]});
        }
        if (machine.battery) {
            out.push({label: 'Battery', value: `${machine.battery.percent}%`, more: [machine.battery.status]});
        }
    }

    const tailnet = machine.tailnet ? [machine.tailnet.name, machine.tailnet.ip].filter(v => v) : [];
    if (tailnet.length > 0) {
        out.push({label: 'Tailnet', value: tailnet[0], more: tailnet.slice(1), is_code: true});
    }
    if (Array.isArray(machine.addresses) && (machine.addresses.length > 0)) {
        out.push({label: 'Addresses', value: machine.addresses[0], more: machine.addresses.slice(1), is_code: true});
    }
    if (machine.docker === null) {
        out.push({label: 'Docker', value: 'none — a service on it cannot start', more: [], is_bad: true});
    }
    else {
        out.push({label: 'Docker', value: machine.docker, more: []});
    }
    return out;
}

// A day as the card says it: 8 October
function day_of(ms)
{
    const at = new Date(ms);
    return `${at.getDate()} ${MONTHS[at.getMonth()]}`;
}

export default machine_system_facts_of;
