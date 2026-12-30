import CATEGORIES, {HOME} from './categories.js';
import GROUP_HUES from './group_hues.js';
import machine_light from './machine_light.js';
import name_hue from './name_hue.js';

// The picture in the head of a page (page_top): of an app its letter on its own colour and of a
// machine how it is drawn, both as Home has them; of anything else the icon of the page it is on, on
// the colour of the page's group.
//
//     category    the page's key in CATEGORIES, or 'home'
//     service     the app open, or something of its own (a new address), or null
//     remote      the machine open, or null
//     icon        the icon of a machine's tab with something open under it, a container of its
//                 Docker, or ''
//     state       the status: its health and its time now, for a machine's light
//
//     {icon, letter, hue, machine}    machine: {kind, light, work}, or null
function page_tile({category, service, remote, icon, state})
{
    const page = CATEGORIES.find(v => v.key === category) || HOME;
    const out = {icon: icon || page.icon, letter: '', hue: GROUP_HUES[page.group], machine: null};
    if (service !== null) {
        out.letter = Array.from(service.title || service.name)[0].toUpperCase();
        out.hue = name_hue(service.name);
    }
    else if ((remote !== null) && (icon === '')) {
        out.machine = {kind: remote.kind, light: machine_light(remote, state.health, state.now), work: remote.work};
    }
    return out;
}

export default page_tile;
