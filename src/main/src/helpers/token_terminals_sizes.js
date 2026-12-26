const token_terminals_of = require('./token_terminals_of');
const token_terminals_read = require('./token_terminals_read');
const token_terminals_size_add = require('./token_terminals_size_add');

// What the recordings of each token take, {bytes, since} by its id: what is on the disk is looked
// through once, and what is written after that is added as it is written
async function token_terminals_sizes(app)
{
    const terminals = token_terminals_of(app);
    if (terminals.reading === null) {
        terminals.reading = sizes_read(app, terminals);
    }
    try {
        await terminals.reading;
    }
    catch (error) {
        terminals.reading = null;
        throw error;
    }
    return terminals.sizes_by_id;
}

// A part this process began is counted by whoever writes it
async function sizes_read(app, terminals)
{
    for (const part of await token_terminals_read(app)) {
        if ((terminals.began === null) || (part.time < terminals.began)) {
            token_terminals_size_add(app, part.id, part.time, part.bytes);
        }
    }
}

module.exports = token_terminals_sizes;
