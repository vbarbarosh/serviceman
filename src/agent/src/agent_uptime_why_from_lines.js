const os = require('os');

// A stall that kept servermon silent for longer than a gap fills more of the kernel's 10-second
// average than this
const OVERLOAD_PERCENT = 50;

// Why servermon wrote nothing between two of its lines, both of one boot:
//
//     slept      the machine slept for most of it
//     memory     the machine was overloaded: its tasks waited for memory, or
//     disk       for the disk, or
//     cpu        for a CPU
//     servermon  only servermon had stopped, and another one wrote the second line
//     stopped    servermon had stopped or the machine slept: lines from before servermon said how
//                long the machine has slept, on a machine that has
//     null       none of these
//
// A line's `wait` is the percent of the 10 seconds before it some task waited: a stall is in the
// line after it, or in the one before, when it began while that one was being read.
function agent_uptime_why_from_lines(line_before, line_after)
{
    let after;
    let before;
    try {
        before = JSON.parse(line_before);
        after = JSON.parse(line_after);
    }
    catch {
        return null;
    }
    const gap = (Date.parse(after.time) - Date.parse(before.time))/1000;
    const slept = slept_between(before, after);
    if (slept === null) {
        return 'stopped';
    }
    if (slept > (gap/2)) {
        return 'slept';
    }
    const cpu = wait_most(before, after, 'cpu');
    const disk = wait_most(before, after, 'io');
    const memory = wait_most(before, after, 'memory');
    if (memory > OVERLOAD_PERCENT) {
        return 'memory';
    }

    // The one before had ended: one the agent found silent and started again may have been held
    // by the disk or the CPU
    if (['gone', 'none'].includes(after.started)) {
        return 'servermon';
    }
    if (Math.max(cpu, disk) > OVERLOAD_PERCENT) {
        return (disk > cpu) ? 'disk' : 'cpu';
    }
    return ((after.cpu === null) && after.wait) ? 'servermon' : null;
}

// The seconds the machine slept between the lines. For lines from before servermon said it: 0 on a
// machine awake ever since, null on one that has slept or was booted after them.
function slept_between(before, after)
{
    if ((before.slept !== undefined) && (after.slept !== undefined)) {
        return after.slept - before.slept;
    }

    // os.uptime() counts on while the machine sleeps, the clock behind process.hrtime does not
    const up = os.uptime();
    const awake = Number(process.hrtime.bigint())/1e9;
    const has_slept = (up - awake) > 1;
    return (has_slept || (Date.parse(before.time) < (Date.now() - up*1000))) ? null : 0;
}

// 0 on a kernel without /proc/pressure: its lines have no wait
function wait_most(before, after, name)
{
    return Math.max(...[before, after].map(v => (v.wait ? v.wait[name] : 0)));
}

module.exports = agent_uptime_why_from_lines;
