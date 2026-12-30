import door_form from './door_form.js';
import door_rule_state from './door_rule_state.js';
import door_rule_written from './door_rule_written.js';
import page_under from './page_under.js';
import service_address from './service_address.js';
import tailnet_link from './tailnet_link.js';
import under_page from './under_page.js';

// Every address of a service in one line, the row of them on its page: the names it answers at on
// serviceman, its port on the tailnet, and the names machines' doors answer for it, each with its
// door and what is wrong with it; then the wall in front and the requests it has served. A door's
// machine leads to the name's own page on Doors, where it is changed, set aside or taken away. The
// form of a new one is a page under the service's, /services/<name>/addresses/new.
//
// Emits: door(key), a name's own page asked for, by its key on Doors
const service_doors = {
    template: `
<span class="svc-doors">
    <span v-if="is_none" class="muted">none: it only runs</span>
    <a v-for="item of own" :key="item.host" :href="item.url" target="_blank" rel="noopener">{{ item.host }} ↗</a>
    <tailnet-link :state="state" :name="view.name"/>
    <span v-for="row of rows" :key="door_key(row) + row.host" class="svc-door" :class="{off: row.off}">
        <a v-if="(row.url !== null)" :href="row.url" target="_blank" rel="noopener">{{ row.host }} ↗</a><span v-else>{{ row.host }}</span>
        <span class="muted">at <button type="button" class="link" :title="(row.pattern === null) ? row.state.hint : (row.state.hint + '. By the one rule for every app under ' + row.pattern)" @click="$emit('door', door_key(row))">{{ row.title }}</button></span>
        <span v-if="(row.state.tone !== 'run')" :class="({bad: 'bad', busy: 'warn'}[row.state.tone] || 'muted')" :title="row.state.hint">{{ row.state.text }}</span>
        <span v-if="((row.auth !== null) && (view.auth === null))" class="muted">behind {{ row.auth }}</span>
    </span>
    <span v-if="(view.auth !== null)" class="muted" title="Every visitor signs in there first, at every address it has">behind {{ view.auth }}</span>
    <span v-if="(view.publish.hosts.length > 0)" class="muted" title="Served since serviceman began counting">{{ requests_said }}</span>
    <under-page :at="['addresses', 'new']" name="New address">
        <door-form title="New address" create_label="Add the address" :state="state" :to="view.name" @cancel="leave" @saved="leave"/>
    </under-page>
</span>
`,
    components: {'door-form': door_form, 'tailnet-link': tailnet_link, 'under-page': under_page},
    props: {
        // The service, and the status it is in, for the machines and the walls there are
        view: {type: Object, required: true},
        state: {type: Object, required: true},
    },
    emits: ['door'],
    computed: {
        // Its names on serviceman, the one its cards open first
        own: function () {
            const first = service_address(this.view, this.state).host;
            const hosts = this.view.publish.hosts.filter(v => (v !== first));
            return ((first === '') ? [] : [first, ...hosts]).map(v => service_address(Object.assign({}, this.view, {publish: {hosts: [v]}}), this.state));
        },
        // Every name on every machine that this service answers: its own rules, and its addresses
        // under a rule of "*", which is every app's under its pattern and changed on Doors
        rows: function () {
            const names = this.state.services.map(v => v.name);
            const own = this.view.publish.hosts.map(v => v.split('/')[0]);
            const out = [];
            for (const remote of this.state.remotes) {
                const inbound = remote.inbound || {};
                for (const [written, value] of Object.entries(inbound)) {
                    const rule = (typeof value === 'string') ? {service: value} : value;
                    const hosts = (rule.service === '*') ? own.filter(v => (door_rule_written(inbound, v) === written)) : ((rule.service === this.view.name) ? [written] : []);
                    for (const host of hosts) {
                        out.push({
                            host,
                            machine: remote.name,
                            title: remote.title || remote.name,
                            pattern: (rule.service === '*') ? written : null,
                            off: (rule.off === true),
                            auth: this.view.auth || rule.auth || null,
                            url: (host.startsWith('*') || (rule.off === true)) ? null : `https://${host}`,
                            state: door_rule_state(rule, remote, names),
                        });
                    }
                }
            }
            return out;
        },
        is_none: function () {
            const ports = this.state.app_ports;
            const has_port = (ports !== undefined) && (ports !== null) && (ports[this.view.name] !== undefined);
            return (this.own.length === 0) && (this.rows.length === 0) && (has_port === false);
        },
        requests_said: function () {
            const {requests, inflight} = this.view;
            const count = `${requests.toLocaleString('en-US')} ${(requests === 1) ? 'request' : 'requests'}`;
            return (inflight > 0) ? `${count}, ${inflight} now` : count;
        },
    },
    methods: {
        // The key on Doors of the rule that gives the name
        door_key: function (row) {
            return `${(row.pattern === null) ? row.host : row.pattern}@${row.machine}`;
        },
        leave: function () {
            page_under.leave();
        },
    },
};

export default service_doors;
