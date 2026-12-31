const zip_entries = require('./zip_entries');

// The files go to the machine as a ustar tar, whose sizes are eleven octal digits
const TAR_FILE_LIMIT_BYTES = 0o77777777777;
// What serviceman runs itself: it runs whatever mode the zip gives it, since a zip made where
// the run bits were lost would leave the app unable to start (app_files_send.js does the same)
const RUN_BY_SERVICEMAN = ['bin/run', 'bin/configure', 'bin/build'];
// The files docker compose reads in a folder, in the order it looks for them; the page's
// app_entries_read.js has the same list
const COMPOSE_FILES = ['compose.yaml', 'compose.yml', 'docker-compose.yaml', 'docker-compose.yml'];

// A zip of an app folder sent to serviceman, judged as the page judges one picked there
// (src/main/public/app_entries_read.js and app_data_apart.js): what is under its one top
// folder when it has one, whether that is an app folder at all, and its data/ set apart, since
// data/ is the running app's alone and a version's own never reaches it. What comes back goes
// to the machine as one tar; what is wrong is thrown as a sentence with the zip's label in it.
// Every file is unpacked once here, to its last byte and kept nowhere, so a zip that breaks
// halfway is refused before anything of it is sent; it is unpacked again as it is sent.
//
//     label   what was sent, as the sender names it: ai-lab.zip
//     source  the path of the zip, or its bytes as a Buffer
//     firsts  the files an app starts with, one of them: ['bin/run'] for a program,
//             COMPOSE_FILES for a docker service kept as a folder
//     folder  the folder of a repository that is the app, tools/lab, in a zip GitHub made of all of
//             it; undefined or '' where the zip is the app
//
//     {items, files, bytes, data_files, configure, build}
//     items       [{path, dir, mtime_s}, {path, mode, mtime_s, size, stream()}], paths under the app's folder
//     files       how many files go, folders not counted
//     bytes       their bytes together
//     data_files  how many files its data/ held, left out; null when it had none
//     configure   whether it has bin/configure
//     build       whether it has bin/build
async function app_zip_items(label, source, firsts, folder)
{
    const entries = folder_entries(entries_read(label, source), folder);
    // Such a file at the top is an app as it is; one folder holding everything is the app's folder
    const tops = Array.from(new Set(entries.map(v => v.name.slice(0, v.name.indexOf('/') + 1))));
    const at_top = entries.some(v => firsts.includes(v.name));
    const top = ((at_top === false) && (tops.length === 1) && (tops[0] !== '')) ? tops[0] : '';
    const kept = entries.filter(v => in_data(top, v) === false);
    const data_files = entries.filter(v => in_data(top, v) && (v.dir === false)).length;
    const names = kept.filter(v => v.dir === false).map(v => v.name.slice(top.length));
    if (entries.some(v => v.link)) {
        throw new Error(`${label} holds links, which are not sent: put the files they point at in their place.`);
    }
    if (names.length === 0) {
        throw new Error(`${label} is empty.`);
    }
    if (firsts.some(v => names.includes(v)) === false) {
        const said = (firsts.length === 1) ? firsts[0] : `${firsts.slice(0, -1).join(', ')} or ${firsts[firsts.length - 1]}`;
        throw new Error(`${label} has no ${said}, at its top or in its one folder: an app folder starts with it.`);
    }
    const out = {items: [], files: names.length, bytes: 0, data_files: (data_files === 0) ? null : data_files, configure: names.includes('bin/configure'), build: names.includes('bin/build')};
    for (const entry of kept) {
        const path = entry.name.slice(top.length);
        if (path === '') {
            continue;
        }
        if (path_leaves(path)) {
            throw new Error(`${label} names ${entry.name}, which leads outside the folder.`);
        }
        if (entry.dir) {
            out.items.push({path, dir: true, mtime_s: entry.mtime_s});
            continue;
        }
        if (entry.size > TAR_FILE_LIMIT_BYTES) {
            throw new Error(`${label} holds ${entry.name}, of ${entry.size} bytes: a file above 8 GiB is not sent.`);
        }
        const first = await entry_check(label, entry);
        out.items.push({path, mode: mode_of(path, entry.mode, first), mtime_s: entry.mtime_s, size: entry.size, stream: entry.stream});
        out.bytes += entry.size;
    }
    return out;
}

// What the zip lists, or what is wrong with it, said with the zip's name first
function entries_read(label, source)
{
    try {
        return zip_entries(source);
    }
    catch (error) {
        throw new Error(`${label}: ${error.message}`);
    }
}

// What is in one folder of a repository, named from there on. GitHub zips a repository under one
// folder, you-tools-0123456/
function folder_entries(entries, folder)
{
    if ((folder === undefined) || (folder === '') || (entries.length === 0)) {
        return entries;
    }
    const top = `${entries[0].name.slice(0, entries[0].name.indexOf('/') + 1)}${folder}/`;
    return entries.filter(v => v.name.startsWith(top)).map(v => Object.assign({}, v, {name: v.name.slice(top.length)}));
}

// A file unpacked to its end, or what is wrong with it; its first two bytes, for its mode
async function entry_check(label, entry)
{
    let first = Buffer.alloc(0);
    try {
        for await (const chunk of entry.stream()) {
            if (first.length < 2) {
                first = Buffer.concat([first, chunk.subarray(0, 2 - first.length)]);
            }
        }
    }
    catch (error) {
        throw new Error(`${label}: ${error.message}`);
    }
    return first;
}

// lab/data/settings.json is in data/; lab/database.txt is not
function in_data(top, entry)
{
    return entry.name.slice(top.length).startsWith('data/');
}

// A name the machine's agent would refuse anyway, said here before anything is sent
function path_leaves(path)
{
    return path.startsWith('/') || path.split('/').includes('..');
}

// The mode the zip gives a file, or a guess when it gives none; what serviceman runs runs
function mode_of(path, mode, bytes)
{
    const given = (mode !== 0) ? mode : mode_guess(path, bytes);
    return RUN_BY_SERVICEMAN.includes(path) ? (given | 0o111) : given;
}

// A file with no mode of its own runs when it is in bin/ or is a script, #! first
function mode_guess(path, bytes)
{
    if (path.startsWith('bin/')) {
        return 0o755;
    }
    return ((bytes[0] === 0x23) && (bytes[1] === 0x21)) ? 0o755 : 0o644;
}

app_zip_items.entries_read = entries_read;
app_zip_items.entry_check = entry_check;
app_zip_items.path_leaves = path_leaves;

module.exports = app_zip_items;
module.exports.COMPOSE_FILES = COMPOSE_FILES;
