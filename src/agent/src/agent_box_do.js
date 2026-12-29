const agent_box_argv = require('./agent_box_argv');
const agent_box_stream = require('./agent_box_stream');
const agent_dir = require('./agent_dir');
const fs = require('fs');
const os = require('os');
const path = require('path');

const KB = 1024;

// What a move needs done as root over one folder a container writes, or one docker volume, in a box
// (agent_box_argv): every other thing of the machine stays out of its reach.
//
//     {action: 'check'}            whether a box runs here at all, {}
//     {action: 'size', source}     how much it holds, {bytes}, as du counts it
//     {action: 'make', source}     a folder that is not there made, with those above it, {}
//     {action: 'remove', source}   a folder deleted with all in it, whoever owns it, {}
async function agent_box_do(options, params)
{
    if (params.action === 'check') {
        await box_run(options, {source: null, write: false, argv: ['tar', '--version']});
        return {};
    }
    const source = String(params.source);
    if (params.action === 'size') {
        const said = await box_run(options, {source, write: false, argv: ['du', '-sk', agent_box_argv.INSIDE]});
        return {bytes: parseInt(said, 10)*KB};
    }
    if ((path.isAbsolute(source) === false) || (path.resolve(source) !== source) || (source === '/')) {
        throw new Error(`a folder is a path from /, and ${JSON.stringify(source)} is not one`);
    }
    if (params.action === 'make') {
        // Seen from the nearest folder that is there: the box has nothing else of the machine
        const there = folder_above(source);
        if (there !== source) {
            await box_run(options, {source: there, write: true, argv: ['mkdir', '-p', '--', path.join(agent_box_argv.INSIDE, path.relative(there, source))]});
        }
        return {};
    }
    if (params.action === 'remove') {
        // Whatever it is asked: root's rm is the one that would not be stopped by anything
        if ([os.homedir(), agent_dir()].some(v => (v === source) || v.startsWith(`${source}/`))) {
            throw new Error(`${source} holds the home of this machine's agent, and is not deleted`);
        }
        await box_run(options, {source: path.dirname(source), write: true, argv: ['rm', '-rf', '--', path.join(agent_box_argv.INSIDE, path.basename(source))]});
        return {};
    }
    throw new Error(`a box knows nothing called ${JSON.stringify(String(params.action))}`);
}

function box_run(options, box)
{
    return new Promise(function (resolve, reject) {
        const chunks = [];
        const stream = agent_box_stream(options, box);
        stream.on('data', v => chunks.push(v));
        stream.on('error', reject);
        stream.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
        stream.end();
    });
}

function folder_above(source)
{
    let out = source;
    while ((fs.existsSync(out) === false) && (out !== path.dirname(out))) {
        out = path.dirname(out);
    }
    return out;
}

module.exports = agent_box_do;
