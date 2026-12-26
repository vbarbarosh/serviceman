const token_terminals_close = require('./token_terminals_close');
const token_uses_flush = require('./token_uses_flush');

// serviceman leaving: the uses still going on end with it, and their lines say so, and what
// waits of every token's history, the recordings of its terminals included, is on the disk
// before the process goes
async function token_uses_close(app)
{
    for (const item of app.control_token_live) {
        item.live.use.cut = 'serviceman stopped';
        item.live.finish();
    }
    await token_terminals_close(app);
    await Promise.all(Array.from(app.token_uses.keys()).map(v => token_uses_flush(app, v, true)));
}

module.exports = token_uses_close;
