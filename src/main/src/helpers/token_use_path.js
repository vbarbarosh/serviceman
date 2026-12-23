const is_secret_name = require('./is_secret_name');
const url_logged = require('./url_logged');

const PATH_MAX = 2000;

// The address a token asked, as its history keeps it. At a door a token may be given
// (control_route_right) the query is a folder or a machine, so it stays, but for a value under a
// name such as token or password; any other door may be asked anything at all, and its query
// keeps the names alone, as in the log (url_logged).
function token_use_path(url, is_known)
{
    const mark = url.indexOf('?');
    if ((is_known === false) || (mark === -1)) {
        return url_logged(url).slice(0, PATH_MAX);
    }
    const pairs = url.slice(mark + 1).split('&').map(pair_kept);
    return `${url.slice(0, mark)}?${pairs.join('&')}`.slice(0, PATH_MAX);
}

// A name may be written with any of its letters as %74: it is read as whoever answers reads it
function pair_kept(pair)
{
    const name = Array.from(new URLSearchParams(pair).keys()).join('');
    return is_secret_name(name) ? `${pair.split('=')[0]}=***` : pair;
}

module.exports = token_use_path;
