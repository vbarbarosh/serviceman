import service_uptime from './service_uptime.js';

// A service's Overview: when it ran (service_uptime), which no other tab of its page shows. What it
// prints is its Logs'; what runs and its addresses are its Settings', with Edit there; how long it
// is up and its machine's numbers are in the head above it; its failed starts, and its last lines
// while it starts or once it failed, are in the note there. Only what serviceman drives, a program
// or an image, has an Overview (service_tab_allowed).
//
//     view       a service of the status
//     @settings  Settings picked
const service_overview = {
    template: `
<article id="detail" class="list">
    <service-uptime :key="('uptime-' + view.name)" :view="view"/>
    <p class="muted svc-ov-more">What runs and its addresses: on <button type="button" class="link" @click="$emit('settings')">Settings</button>.</p>
</article>
`,
    components: {'service-uptime': service_uptime},
    props: ['view'],
    emits: ['settings'],
};

export default service_overview;
