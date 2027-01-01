const agent_hardware_named = require('./agent_hardware_named');
const agent_hardware_read = require('./agent_hardware_read');
const path = require('path');

const DIR = 'sys/class/power_supply';
const BATTERIES_MAX = 8;
const MICRO = 1000000;

// The batteries: how full each is, and how much it still holds of what it was made for. Its serial number
// is not read.
//
//     [{maker, model, technology: 'Li-ion', percent: 80, status: 'Discharging', health: 91, wh: 51.9, wh_made_for: 57, cycles: 214}]
async function agent_hardware_batteries(base)
{
    const names = (await agent_hardware_read.names(path.join(base, DIR))).filter(v => v.startsWith('BAT'));
    return await Promise.all(names.slice(0, BATTERIES_MAX).map(v => battery_read(path.join(base, DIR, v))));
}

async function battery_read(dir)
{
    const [maker, model, technology, status] = await Promise.all(['manufacturer', 'model_name', 'technology', 'status'].map(v => agent_hardware_read.text(path.join(dir, v))));
    const [percent, cycles, energy, energy_made_for, charge, charge_made_for] = await Promise.all(['capacity', 'cycle_count', 'energy_full', 'energy_full_design', 'charge_full', 'charge_full_design'].map(v => agent_hardware_read.number(path.join(dir, v))));

    // One says its energy, in millionths of a watt-hour, another its charge alone
    const is_known = (energy_made_for > 0) || (charge_made_for > 0);
    const share = (energy_made_for > 0) ? (energy/energy_made_for) : (charge/charge_made_for);
    return agent_hardware_read.known({
        maker: agent_hardware_named(maker),
        model: agent_hardware_named(model),
        technology: agent_hardware_named(technology),
        percent,
        status: agent_hardware_named(status),
        health: is_known ? Math.round(share*100) : null,
        wh: (energy > 0) ? energy/MICRO : null,
        wh_made_for: (energy_made_for > 0) ? energy_made_for/MICRO : null,
        cycles: cycles || null,
    });
}

module.exports = agent_hardware_batteries;
