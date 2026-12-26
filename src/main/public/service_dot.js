import service_trouble_said from './service_trouble_said.js';

// A service's state as the colour of its dot and its pill: failed when anything is wrong with it
// (service_trouble_said), its phase else
//
//     remotes   the machines' views, as the status has them
function service_dot(service, remotes)
{
    // The time is for the words alone
    return (service_trouble_said(service, remotes, 0) === '') ? service.phase : 'failed';
}

export default service_dot;
