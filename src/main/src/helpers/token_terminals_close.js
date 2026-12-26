const token_terminals_of = require('./token_terminals_of');

// serviceman leaving: every recording being made ends with what came so far, and it and the
// lines entered are on the disk before the process goes
async function token_terminals_close(app)
{
    const terminals = token_terminals_of(app);
    await Promise.all(Array.from(terminals.records).map(v => v.stop()));
    await terminals.lock;
}

module.exports = token_terminals_close;
