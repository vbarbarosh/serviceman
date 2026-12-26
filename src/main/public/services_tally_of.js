import service_trouble_said from './service_trouble_said.js';

// Services' word beside its name on Home: how many there are, or, red, how many do not work, as
// many as Services says need you
//
//     remotes   the machines' views, as the status has them
function services_tally_of(services, remotes)
{
    // The time is for the words alone
    const down = services.filter(v => (service_trouble_said(v, remotes, 0) !== '')).length;
    if (down === 0) {
        return {text: String(services.length), state: 'muted', title: ''};
    }
    return {text: `${down} not working`, state: 'bad', title: `${down} of ${services.length} not working`};
}

export default services_tally_of;
