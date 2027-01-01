const fs = require('fs');
const path = require('path');

// A card NVIDIA's own driver runs has a slot in here, `0000:01:00.0`, beside files of the driver's
const DRIVER_DIR = '/sys/bus/pci/drivers/nvidia';

// The version of the driver that runs: `550.54.14`
const VERSION_FILE = '/sys/module/nvidia/version';

// Where NVIDIA's toolkit writes, looked through for a docker that has no folder while CDI is off in it
const DIRS = ['/etc/cdi', '/var/run/cdi'];

// A file of CDI as podman and docker read it, by its name; one of the toolkit's has tens of KB
const RE_FILE = /\.(json|yaml)$/;
const FILE_BYTES_MAX = 1024*1024;

// Lines of it, in YAML, or in JSON with each on a line of its own: the cards it is for, all of them
// under one name, each thing of the machine it gives, and /dev/null among its mounts
const RE_KIND = /^ *"?kind"?: *["']?nvidia\.com\/gpu["']?,? *$/m;
const RE_ALL = /^[ -]*"?name"?: *["']?all["']?,? *$/m;
const RE_GIVEN = /^[ -]*"?(?:hostPath|path)"?: *["']?(\/[^"'\n]+?)["']?,? *$/gm;
const RE_VOID = /^[ -]*"?hostPath"?: *["']?\/dev\/null["']?,? *$/m;

// What the NVIDIA card of this machine lacks to be given to a program in a container: '' for nothing,
// null where there is no such card. A container gets it by the file NVIDIA's Container Toolkit writes
// for docker and podman, which lists the card's nodes and the driver's libraries (CDI), so it is that
// file that is looked at. The card itself is not asked: it may sleep.
//
//     'engine'    a docker or podman that reads such files
//     'toolkit'   the file, where this engine reads it
//     'file'      a file of the driver that runs: this one names another, or something that is gone, or is
//                 one the toolkit's 1.20.2 wrote, and a container made by it would not start
//     'cdi'       a docker told to read it: it can, and is told not to
//
//     engine   {cdi_dirs, rootless}, of this machine: agent_resources
//     base     a folder that stands for the root of the machine
function nvidia_lacks(engine, base = '')
{
    if (has_card(base) === false) {
        return null;
    }
    const dirs = ((engine === undefined) || (engine === null)) ? null : engine.cdi_dirs;
    if ((dirs === undefined) || (dirs === null)) {
        return 'engine';
    }
    const text = file_read(base, (dirs.length === 0) ? DIRS : dirs);
    if (text === null) {
        return 'toolkit';
    }

    // The toolkit's 1.20.2 mounts /dev/null, and by its makers a container with users of its own does
    // not start with that: a newer toolkit writes the file without
    if ((engine.rootless && RE_VOID.test(text)) || (is_of_driver(base, text) === false)) {
        return 'file';
    }
    return (dirs.length === 0) ? 'cdi' : '';
}

function has_card(base)
{
    try {
        return fs.readdirSync(path.join(base, DRIVER_DIR)).some(v => v.includes(':'));
    }
    catch {
        return false;
    }
}

// The file these folders have for NVIDIA's cards, as the engines pick it: the last folder that has one
// wins, and of two in one folder neither is taken. null for none, and where a folder cannot be read
function file_read(base, dirs)
{
    let out = null;

    try {
        for (const dir of dirs) {
            const texts = texts_read(path.join(base, dir));
            if (texts.length > 1) {
                return null;
            }
            if (texts.length === 1) {
                out = texts[0];
            }
        }
        return out;
    }
    catch {
        return null;
    }
}

function texts_read(dir)
{
    if (fs.existsSync(dir) === false) {
        return [];
    }
    const texts = fs.readdirSync(dir).filter(v => RE_FILE.test(v)).map(v => text_read(path.join(dir, v)));
    return texts.filter(v => (RE_KIND.test(v) && RE_ALL.test(v)));
}

// '' for a file that is none: one that cannot be read, a broken one, a huge one
function text_read(file)
{
    try {
        const stat = fs.statSync(file);
        if ((stat.isFile() === false) || (stat.size > FILE_BYTES_MAX)) {
            return '';
        }
        const text = fs.readFileSync(file, 'utf8');
        return file.endsWith('.json') ? JSON.stringify(JSON.parse(text), null, 1) : text;
    }
    catch {
        return '';
    }
}

// Libraries have the driver's version in their names. An update puts others in their place while the
// driver from before it runs on, until the machine is restarted: so both are looked at
function is_of_driver(base, text)
{
    let version;

    try {
        version = fs.readFileSync(path.join(base, VERSION_FILE), 'utf8').trim();
    }
    catch {
        return false;
    }
    return (version !== '') && text.includes(version) && Array.from(text.matchAll(RE_GIVEN)).every(v => fs.existsSync(path.join(base, v[1])));
}

module.exports = nvidia_lacks;
