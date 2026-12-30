// Waits until every line written to serviceman's own log so far is in its file: a line goes there
// a moment after what it tells of, and who reads the file for that would miss it
async function log_flushed(app)
{
    const {stream, dead} = app.file_log;
    if (dead || (stream === null) || stream.writableEnded) {
        return;
    }
    await new Promise(v => stream.write('', v));
}

module.exports = log_flushed;
