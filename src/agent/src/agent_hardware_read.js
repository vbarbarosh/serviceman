const fs = require('fs');
const path = require('path');

// A name or a number a device gives is short: what is longer is cut
const TEXT_MAX = 200;
const NAMES_MAX = 1024;

// Whatever draws nothing, a control character or one that turns the text around it
const RE_UNSEEN = /\p{C}+/gu;

// A file of /sys, /proc or /run as it is, or null: one that is not there or not for this user is a
// thing this machine does not say, and never an error
async function agent_hardware_read(file)
{
    try {
        return await fs.promises.readFile(file, 'utf8');
    }
    catch {
        return null;
    }
}

// The one value of a file, cleaned; null for none
agent_hardware_read.text = async function (file) {
    return agent_hardware_read.clean(await agent_hardware_read(file));
};

agent_hardware_read.number = async function (file) {
    const text = await agent_hardware_read.text(file);
    return ((text === null) || Number.isNaN(Number(text))) ? null : Number(text);
};

// What is in a folder, cpu2 before cpu10; [] for no folder
agent_hardware_read.names = async function (dir) {
    try {
        const names = await fs.promises.readdir(dir);
        return names.sort((a, b) => a.localeCompare(b, 'en', {numeric: true})).slice(0, NAMES_MAX);
    }
    catch {
        return [];
    }
};

// Where a link leads in the end, which for a device says what it hangs on; null for none
agent_hardware_read.place = async function (file) {
    try {
        return await fs.promises.realpath(file);
    }
    catch {
        return null;
    }
};

// The name of what a link leads to: of a device's `driver`, the driver; null for none
agent_hardware_read.link_name = async function (file) {
    try {
        return path.basename(await fs.promises.readlink(file));
    }
    catch {
        return null;
    }
};

// A device's own words, for a page and for a text to paste: on one line, with nothing unseen in them
agent_hardware_read.clean = function (text) {
    const said = (text === null) ? '' : text.replace(RE_UNSEEN, ' ').replace(/\s+/g, ' ').trim().slice(0, TEXT_MAX);
    return (said === '') ? null : said;
};

// An object with what is known of it alone: what could not be read has no key
agent_hardware_read.known = function (object) {
    return Object.fromEntries(Object.entries(object).filter(v => (v[1] !== null)));
};

module.exports = agent_hardware_read;
