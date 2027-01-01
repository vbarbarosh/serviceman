import format_ms from './format_ms.js';
import title_line_of from './title_line_of.js';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

// The facts of the Hardware card's first block, System: what every agent says of its remote with each
// beat, as machine_facts_of has its own. How its devices stand for apps is beside them (device_fact_of).
//
//     view    the remote as the status has it, its `machine` not null
//     now     the time now, in ms
function machine_system_facts_of(view, now)
{
    const machine = view.machine;
    const out = [{label: 'System', value: (machine.os || machine.platform), more: []}];
    if (machine.os) {
        out.push({label: 'Kernel', value: machine.platform, more: []});
    }
    out.push({label: 'Arch', value: machine.arch, more: []});
    const hostname = title_line_of({name: view.name, title: machine.hostname});
    if (hostname !== '') {
        out.push({label: 'Hostname', value: hostname, more: []});
    }

    // What moves is said of a remote that is here: one away is up no more
    if (view.phase === 'online') {
        if (machine.uptime_ms !== null) {
            out.push({label: 'Uptime', value: format_ms(machine.uptime_ms), more: [`since ${day_of(now - machine.uptime_ms)}`]});
        }
        if (machine.temperature) {
            out.push({label: 'Temperature', value: `${machine.temperature.c}°C`, more: [machine.temperature.of]});
        }
        if (machine.battery) {
            out.push({label: 'Battery', value: `${machine.battery.percent}%`, more: [machine.battery.status]});
        }
    }

    if (machine.docker === null) {
        out.push({label: 'Docker', value: 'none', more: [], is_bad: true});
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
