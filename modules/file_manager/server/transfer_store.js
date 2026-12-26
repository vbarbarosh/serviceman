const fs = require('fs');
const path = require('path');

const DIR_MODE = 0o700;
const FILE_MODE = 0o600;

// The names it gives its files; whatever else is in the folder is not its own, and stays
const RE_COPY = /^([0-9a-f]{16})\.json$/;
const RE_WALK = /^([0-9a-f]{16})\.walk$/;
const RE_TEMP = /^([0-9a-f]{16}\.(json|walk)|queue\.json)\.new$/;

// How many characters of a walk go to the file at once
const WALK_CHUNK_CHARS = 1024*1024;

// What a queue of copies writes down of itself (transfer_queue), so a host that starts again goes
// on with them: a folder of the host's own, for it alone, 0700 and its files 0600.
//
//     queue.json     {paused}
//     <id>.json      one copy, as far as it is: small, written after every step of it
//     <id>.walk      the steps of a folder's copy, a JSON object a line, and {end: <how many>}
//                    after the last: as long as the folder has names, and so written once
//
// Each is written whole under another name first and then takes its own, so a host that is killed
// meanwhile leaves the one before. A file that cannot be written costs no copy: it is said in the
// log, once until one can be written again, and the copy goes on.
//
//     log(event, fields)   the host's own log
function transfer_store(dir, log)
{
    let failed = false;

    // One writing or removing of a file, its failure said and not thrown
    function attempt(work) {
        try {
            work();
        }
        catch (error) {
            failure_say(error);
        }
    }

    function failure_say(error) {
        if (failed === false) {
            log('transfers_keep_error', {reason: error.message, then: 'the copies go on, and a restart may not know how far they are'});
        }
        failed = true;
    }

    function file_write(name, value) {
        const file = path.join(dir, name);
        fs.mkdirSync(dir, {recursive: true, mode: DIR_MODE});
        fs.writeFileSync(`${file}.new`, `${JSON.stringify(value)}\n`, {mode: FILE_MODE});
        fs.renameSync(`${file}.new`, file);
        failed = false;
    }

    function file_remove(name) {
        fs.rmSync(path.join(dir, name), {force: true});
    }

    // One JSON object of the folder, or null. One that is there and cannot be read is said; one
    // that is cut, or is no object, is taken away, since nothing can come of it.
    function file_read(name) {
        try {
            const value = JSON.parse(fs.readFileSync(path.join(dir, name), 'utf8'));
            if ((value === null) || (typeof value !== 'object')) {
                throw new SyntaxError('it is no JSON object');
            }
            return value;
        }
        catch (error) {
            log('transfers_read_error', {file: name, reason: error.message});
            if (error instanceof SyntaxError) {
                attempt(() => file_remove(name));
            }
            return null;
        }
    }

    return {
        // {paused, records}: what was written down, each copy as it was given. Nothing there, or
        // a folder that cannot be read, is no copy at all.
        read: function () {
            let names = [];
            try {
                names = fs.readdirSync(dir);
            }
            catch (error) {
                if (error.code !== 'ENOENT') {
                    log('transfers_read_error', {file: dir, reason: error.message});
                }
            }
            const queue = names.includes('queue.json') ? file_read('queue.json') : null;
            const records = [];
            for (const name of names.filter(v => RE_COPY.test(v))) {
                const record = file_read(name);
                if (record !== null) {
                    records.push(Object.assign(record, {id: RE_COPY.exec(name)[1]}));
                }
            }
            return {paused: (queue !== null) && (queue.paused === true), records};
        },
        // Walks of no copy of `ids`, and files cut before they had their name, are taken away
        sweep: function (ids) {
            attempt(function () {
                const names = fs.existsSync(dir) ? fs.readdirSync(dir) : [];
                for (const name of names) {
                    const walk = RE_WALK.exec(name);
                    if (RE_TEMP.test(name) || ((walk !== null) && (ids.includes(walk[1]) === false))) {
                        file_remove(name);
                    }
                }
            });
        },
        paused_write: function (paused) {
            attempt(() => file_write('queue.json', {paused}));
        },
        record_write: function (id, record) {
            attempt(() => file_write(`${id}.json`, record));
        },
        record_remove: function (id) {
            attempt(function () {
                file_remove(`${id}.json`);
                file_remove(`${id}.walk`);
            });
        },
        walk_remove: function (id) {
            attempt(() => file_remove(`${id}.walk`));
        },
        // Piece by piece, so the names of a big folder hold the host up for none of it
        walk_write: async function (id, steps) {
            const file = path.join(dir, `${id}.walk`);
            try {
                await fs.promises.mkdir(dir, {recursive: true, mode: DIR_MODE});
                await walk_save(`${file}.new`, steps);
                await fs.promises.rename(`${file}.new`, file);
            }
            catch (error) {
                failure_say(error);
            }
        },
        // Each step of the walk as it was written; throws where the file is not there, or not whole
        walk_lines: async function* (id) {
            let count = 0;
            let rest = '';
            for await (const chunk of fs.createReadStream(path.join(dir, `${id}.walk`), {encoding: 'utf8'})) {
                const lines = (rest + chunk).split('\n');
                rest = lines.pop();
                for (const text of lines) {
                    const line = JSON.parse(text);
                    if (line.end === count) {
                        return;
                    }
                    count++;
                    yield line;
                }
            }
            throw new Error(`the walk was cut after ${count} of its steps`);
        },
    };
}

async function walk_save(file, steps)
{
    const handle = await fs.promises.open(file, 'w', FILE_MODE);
    try {
        let text = '';
        for (const step of steps) {
            text += `${JSON.stringify(step)}\n`;
            if (text.length >= WALK_CHUNK_CHARS) {
                await handle.appendFile(text);
                text = '';
            }
        }
        await handle.appendFile(`${text}${JSON.stringify({end: steps.length})}\n`);
    }
    finally {
        await handle.close();
    }
}

module.exports = transfer_store;
