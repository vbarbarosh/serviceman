import format_ms from './format_ms.js';
import title_line_of from './title_line_of.js';

// A line that is there and empty
const NO_WORDS = '\u00a0';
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

    // What moves is said of a remote that is here
    const is_here = (view.phase === 'online');
    if (machine.uptime_ms !== null) {
        out.push(moving_fact('Uptime', format_ms(machine.uptime_ms), `since ${day_of(now - machine.uptime_ms)}`, is_here));
    }
    if (machine.temperature) {
        out.push(moving_fact('Temperature', `${machine.temperature.c}°C`, machine.temperature.of, is_here));
    }
    if (machine.battery) {
        out.push(moving_fact('Battery', `${machine.battery.percent}%`, machine.battery.status, is_here));
    }

    if (machine.docker === null) {
        out.push({label: 'Docker', value: 'none', more: [], is_bad: true});
    }
    else {
        out.push({label: 'Docker', value: machine.docker, more: []});
    }
    return out;
}

// A remote that is away has a dash in the value's place and its second line empty, so the facts
// after it stay where they are
function moving_fact(label, value, more, is_here)
{
    return is_here ? {label, value, more: [more]} : {label, value: '—', more: [NO_WORDS]};
}

// A day as the card says it: 8 October
function day_of(ms)
{
    const at = new Date(ms);
    return `${at.getDate()} ${MONTHS[at.getMonth()]}`;
}

export default machine_system_facts_of;
