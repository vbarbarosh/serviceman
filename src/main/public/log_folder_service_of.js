// The service a folder's lines are about when none is named, as the agent names it: the folder's
// own name, '' for one with none.
//
//     '/var/log/nginx'     -> 'nginx'
//     '~/app/logs/*.log'   -> 'logs'
//     '/*.log'             -> ''
function log_folder_service_of(path)
{
    const parts = path.split('/').filter(v => (v !== '') && (v !== '~'));
    const last = parts[parts.length - 1] || '';
    return last.includes('*') ? (parts[parts.length - 2] || '') : last;
}

export default log_folder_service_of;
