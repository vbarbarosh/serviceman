import app_tailnet_url from './app_tailnet_url.js';
import https_off_of from './https_off_of.js';

// An app's own port on serviceman's tailnet name, as a link: every device of the tailnet opens it
// there, with nothing set up. Over http while the tailnet gives no certificate, and it says so, why in
// its title. One that does not listen is said in red, with the reason; nothing for a service with no
// port of its own.
//
//     state   the status, with app_ports, {<name>: {port, error}}
//     name    the service
const tailnet_link = {
    template: `
<a v-if="(url !== '')" class="app-tailnet" :class="{http: (https_off !== null)}" :href="url" target="_blank" rel="noopener" :title="title"><svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><rect x="7" y="2" width="10" height="20" rx="2"/><path d="M11 18h2"/></svg>tailnet :{{ own.port }}<template v-if="(https_off !== null)"> · http</template></a>
<span v-else-if="((own !== null) && (own.error !== null))" class="app-tailnet bad" :title="('Port ' + own.port + ' does not listen: ' + own.error + '. Tried again every minute.')">tailnet :{{ own.port }} {{ (/EADDRINUSE/.test(own.error) ? 'taken' : 'closed') }}</span>
`,
    props: {
        state: {type: Object, required: true},
        name: {type: String, required: true},
    },
    computed: {
        // Its port as serviceman says it (app_ports_here): {port, error}, or null
        own: function () {
            const ports = this.state.app_ports;
            return ((ports === undefined) || (ports === null) || (ports[this.name] === undefined)) ? null : ports[this.name];
        },
        url: function () {
            return app_tailnet_url(this.state, this.name);
        },
        https_off: function () {
            return https_off_of(this.state);
        },
        // Where it opens, and why over http where it does
        title: function () {
            const where = `On every device of your tailnet, nothing to set up: ${this.url}`;
            return (this.https_off === null) ? where : `${where}\nhttp only: ${this.https_off.why}. ${this.https_off.fix}`;
        },
    },
};

export default tailnet_link;
