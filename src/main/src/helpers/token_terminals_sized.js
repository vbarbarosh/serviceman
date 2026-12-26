const token_terminals_of = require('./token_terminals_of');

// A terminal of a machine was given another size, by whoever is joined to it: it has the one
// size for all of them, so every recording being made of it has it too
function token_terminals_sized(app, remote, term, size)
{
    for (const record of token_terminals_of(app).records) {
        if ((record.remote === remote) && (record.term === term)) {
            record.sized(size);
        }
    }
}

module.exports = token_terminals_sized;
