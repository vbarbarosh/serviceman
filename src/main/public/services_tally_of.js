import plural from './plural.js';
import service_trouble_said from './service_trouble_said.js';

// Services' word beside its name on Home: how many there are, or, red, how many have an issue, as
// Services counts them
//
//     remotes   the machines' views, as the status has them
function services_tally_of(services, remotes)
{
    // The time is for the words alone
    const down = services.filter(v => (service_trouble_said(v, remotes, 0) !== '')).length;
    if (down === 0) {
        return {text: String(services.length), state: 'muted', title: ''};
    }
    return {text: plural(down, '# issue', '# issues'), state: 'bad', title: ''};
}

export default services_tally_of;
