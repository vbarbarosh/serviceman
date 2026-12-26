import control_call from './control_call.js';

// The config file as it is on disk right now, {path, text, hash}, the hash saying which version
// it is; throws what serviceman said when it refused
function config_read()
{
    return control_call('/api/v1/config', 'GET');
}

export default config_read;
