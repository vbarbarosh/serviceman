const path = require('path');

// The daily file of serviceman's own log a line written at `at` is in, as log_write names it,
// or null when no file is written (SERVICEMAN_LOG_DIR=none)
//
//     at   ms, or an ISO string
function log_file_of(app, at)
{
    if ((app.file_log === undefined) || (app.file_log === null)) {
        return null;
    }
    const date = new Date(at);
    return path.join(app.file_log.dir, `${date.getFullYear()}${String(date.getMonth() + 1).padStart(2, '0')}${String(date.getDate()).padStart(2, '0')}.log`);
}

module.exports = log_file_of;
