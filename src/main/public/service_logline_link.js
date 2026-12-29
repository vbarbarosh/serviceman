import log_folder_service_of from './log_folder_service_of.js';
import logline_link from './logline_link.js';

// The address of Logline's viewer at the lines of a service (logline_link), null where Logline is
// not set or has none of its lines: a folder of files prints nothing, and what an app already
// running writes goes there only while its machine sends its logs and reads a folder of them under
// the app's name. An app that names no machine is found by its name alone, on any of them.
//
//     logline   a view of the config's, as logline_link takes it
//     view      a service of the status
//     remotes   the machines' views, as the status has them
function service_logline_link(logline, view, remotes)
{
    function reads_it(remote) {
        const its_own = (view.remotes.length === 0) || view.remotes.includes(remote.name);
        return its_own && (remote.logline.logs === 'all') && remote.logline.dirs.some(v => ((v.service || log_folder_service_of(v.path)) === view.name));
    }
    if ((view.type === 'files') || ((view.type === 'external') && (remotes.some(reads_it) === false))) {
        return null;
    }
    return logline_link(logline, 'service', view.name, view.remotes);
}

export default service_logline_link;
