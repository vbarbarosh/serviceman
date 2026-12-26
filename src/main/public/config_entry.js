import config_read from './config_read.js';

// A service or a machine as the config file has it now, with the whole config beside it; throws
// what serviceman said when the config could not be read, or that it is gone from it.
//
//     await config_entry('services', 'notes')    // {entry: {name: 'notes', …}, config: {…}}
async function config_entry(list, name)
{
    const config = JSON.parse((await config_read()).text);
    const entry = (config[list] || []).find(v => v.name === name);
    if (entry === undefined) {
        throw new Error(`${name} is not in the config any more`);
    }
    return {entry, config};
}

export default config_entry;
