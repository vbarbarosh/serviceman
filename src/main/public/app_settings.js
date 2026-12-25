import door_name_taken from './door_name_taken.js';
import door_rule_value from './door_rule_value.js';
import door_rule_written from './door_rule_written.js';
import door_rules_write from './door_rules_write.js';
import step_frame from './step_frame.js';
import wall_select from './wall_select.js';

// The service a new public address is protected with unless another is picked: one called this
const WALL_NAME = 'authwall';

// An app's Settings, on its page on Apps (/apps/<name>): its name, its socket for an app on one,
// the wall it is behind, and its public addresses, and nothing more. One Save writes them, and
// what it writes stands beside it: the name and the wall first, in one change of its service, so
// the addresses are written for the name it has now (serviceman moves the ones it had with it).
// The rest of the service is on its own page.
//
// Behind a wall, every visitor signs in before anything of the app answers, at every address it
// has: its own beside serviceman's, and every name a machine's door gives it. Each team may have
// a wall of its own; the list's last option opens the Authwall page to make one.
const app_settings = {
    template: `
<step-frame title="" :steps="steps" :step="0" mode="page" :switchable="false" :busy="busy" busy_label="Saving…" create_label="Save" :can_create="changed" @typed="report('', false)" @cancel="$emit('cancel')" @create="save">
    <template #name>
        <div class="sf-field">
            <label for="app-name">Name</label>
            <input id="app-name" v-model.trim="name" class="sf-mono" maxlength="63" autocomplete="off" autocorrect="off" autocapitalize="none" spellcheck="false" :disabled="busy" aria-describedby="app-name-says" @keydown.enter.prevent="save">
            <p id="app-name-says" class="sf-hint">opens at <code>{{ host_after }}</code></p>
            <p v-if="(app.github !== null)" class="sf-hint">from <a :href="app.github" target="_blank" rel="noopener"><code>{{ app.github }}</code></a>: <b>Update</b>, on its card, takes what is there now</p>
            <p v-if="(tailnet !== '')" class="sf-hint">on every device of your tailnet at <a :href="tailnet" target="_blank" rel="noopener"><code>{{ tailnet }}</code></a><span v-if="(https_off !== null)" class="app-http-why"> · http only: {{ https_off.why }}</span></p>
        </div>
    </template>
    <template #socket>
        <div class="sf-fields">
            <div class="sf-field">
                <label for="app-where">Where its socket is</label>
                <select id="app-where" v-model="where" :disabled="busy">
                    <option value="">in serviceman's own {{ folder }}/ folder</option>
                    <option v-for="item of machines" :key="item.value" :value="item.value">on {{ item.label }}</option>
                </select>
            </div>
            <div class="sf-field">
                <label for="app-socket">The file its app listens on</label>
                <input id="app-socket" v-model.trim="socket" class="sf-mono" :placeholder="socket_default" autocomplete="off" autocorrect="off" autocapitalize="none" spellcheck="false" :disabled="busy" @keydown.enter.prevent="save">
            </div>
        </div>
    </template>
    <template #wall>
        <div class="sf-field">
            <label for="app-wall">Sign-in</label>
            <wall-select id="app-wall" v-model="pick" :walls="walls" :none="(from_apps ? ('as every app: behind ' + app.auth) : 'open: no sign-in')" :self="app.name" :disabled="busy" @create="$emit('walls')"/>
            <p class="sf-hint">{{ ((wall === null) ? 'anyone may open it' : 'every visitor signs in first, at every address') }}</p>
        </div>
    </template>
    <template #addresses>
        <div class="sf-fields">
            <ul v-if="((rules.length > 0) || (by_domain.length > 0))" class="sf-list app-pub">
                <li v-for="row of rules" :key="(row.machine + ' ' + row.host)" class="sf-li" :class="{off: is_gone(row)}">
                    <span class="cr-text"><a :href="('https://' + row.host)" target="_blank" rel="noopener"><code>{{ row.host }}</code></a> <span class="muted">{{ says_of(row) }}</span></span>
                    <button v-if="is_gone(row)" type="button" class="link" :disabled="busy" @click="keep(row)">Keep it</button>
                    <button v-else type="button" class="link" :disabled="busy" :title="('Take ' + row.host + ' away when you save')" @click="drop(row)">Remove</button>
                </li>
                <li v-for="row of by_domain" :key="(row.machine + ' ' + row.host)" class="sf-li">
                    <span class="cr-text"><a :href="('https://' + row.host)" target="_blank" rel="noopener"><code>{{ row.host }}</code></a> <span class="muted">through {{ row.title }}, as every app under {{ row.pattern }}</span></span>
                </li>
            </ul>
            <div class="sf-field">
                <label for="app-pub-host">A new one</label>
                <input id="app-pub-host" v-model.trim="fresh.host" class="sf-mono" :class="{wrong: (fresh_wrong !== '')}" inputmode="url" placeholder="name.example.com" autocomplete="off" autocorrect="off" autocapitalize="none" spellcheck="false" :disabled="busy" aria-describedby="app-pub-says" @keydown.enter.prevent="save">
                <p v-if="(fresh_wrong !== '')" id="app-pub-says" class="sf-hint bad">{{ fresh_wrong }}</p>
                <p v-else id="app-pub-says" class="sf-hint">a name that points at a machine of yours: its door answers it with this app</p>
            </div>
            <template v-if="(fresh.host !== '')">
                <div class="sf-field">
                    <label for="app-pub-machine">Through the door of</label>
                    <select id="app-pub-machine" v-model="fresh.machine" :disabled="busy">
                        <option value="">a machine…</option>
                        <option v-for="item of machines" :key="item.value" :value="item.value">{{ item.label }}</option>
                    </select>
                </div>
                <div v-if="(wall === null)" class="sf-field">
                    <label for="app-pub-auth">Protected by</label>
                    <select id="app-pub-auth" v-model="fresh.auth" :disabled="busy">
                        <option value="">nothing: anyone may reach it</option>
                        <option v-for="item of guards" :key="item" :value="item">{{ item }}</option>
                    </select>
                </div>
            </template>
        </div>
    </template>
    <template #summary>
        <p class="sum-line"><span class="mono">{{ name || 'no name yet' }}</span></p>
        <p class="sum-line"><span>opens at <code>{{ host_after }}</code></span></p>
        <p v-if="(app.socket !== null)" class="sum-line"><span>listens on <code>{{ socket || socket_default }}</code>{{ ((where === '') ? '' : (' on ' + where)) }}</span></p>
        <p class="sum-line"><span>{{ ((wall === null) ? 'no sign-in: anyone may open it' : ('behind ' + wall)) }}</span></p>
        <p v-for="row of written" :key="row.key" class="sum-line"><span><code>{{ row.host }}</code> <span class="muted">{{ row.says }}</span></span></p>
    </template>
    <template #note><span v-if="(note !== '')" :class="(bad ? 'bad' : 'muted')">{{ note }}</span></template>
</step-frame>
`,
    components: {'step-frame': step_frame, 'wall-select': wall_select},
    // saved: with the name it has now, once something was written
    emits: ['cancel', 'saved', 'walls'],
    props: {
        app: {type: Object, required: true},
        // Every machine, with the door rules of each (inbound); the names of every service
        remotes: {type: Array, required: true},
        names: {type: Array, required: true},
        host: {type: String, required: true},
        // Its own port on serviceman's tailnet name, https://serviceman.tail1234.ts.net:3400/, or ''
        tailnet: {type: String, default: ''},
        // Why that link is http, {why, fix, link}, as Health says it; null while it is https
        https_off: {type: Object, default: null},
        // The folder serviceman keeps its own things in, as its owner sees it: data
        folder: {type: String, required: true},
        // walls_of(state), for the Sign-in list
        walls: {type: Array, required: true},
    },
    data: function () {
        return Object.assign({busy: false, note: '', bad: false}, form_from(this.app));
    },
    computed: {
        steps: function () {
            const out = [{key: 'name', name: 'Name', question: 'What is it called?', says: '', answer: this.name}];
            if (this.app.socket !== null) {
                out.push({key: 'socket', name: 'Socket', question: 'Where does it listen?', says: '', answer: this.socket || this.socket_default});
            }
            out.push({key: 'wall', name: 'Sign-in', question: 'Who may open it?', says: '', answer: this.wall || 'anyone'});
            out.push({key: 'addresses', name: 'Public addresses', question: 'Which public addresses does it have?', says: '', answer: (this.fresh_wrong === '') ? 'said' : ''});
            return out;
        },
        // Its public addresses as Save leaves them, and the ones it takes away
        written: function () {
            const out = this.rules.map(v => ({key: `${v.machine} ${v.host}`, host: v.host, says: this.is_gone(v) ? 'taken away' : `through ${v.title}`}));
            if (this.fresh_host !== '') {
                const machine = this.machines.find(v => v.value === this.fresh.machine);
                out.push({key: 'new', host: this.fresh_host, says: (machine === undefined) ? 'new' : `new, through ${machine.label}`});
            }
            return out;
        },
        // Every name a machine's door answers for this app, by a rule of its own
        rules: function () {
            const out = [];
            for (const item of this.remotes) {
                const inbound = ((item.inbound === undefined) || (item.inbound === null)) ? {} : item.inbound;
                for (const host of Object.keys(inbound)) {
                    const rule = (typeof inbound[host] === 'string') ? {service: inbound[host]} : inbound[host];
                    if ((rule.service === this.app.name) || (rule.service === this.current)) {
                        out.push({machine: item.name, title: item.title || item.name, host, off: (rule.off === true), auth: ((rule.auth === undefined) || (rule.auth === null)) ? null : rule.auth});
                    }
                }
            }
            return out;
        },
        // The names a door's rule of "*" gives this app: its own addresses under that rule's
        // pattern. That rule is every app's, so it is said here and changed on Doors.
        by_domain: function () {
            const out = [];
            const own = this.app.publish.hosts.map(v => v.split('/')[0]);
            for (const item of this.remotes) {
                const inbound = ((item.inbound === undefined) || (item.inbound === null)) ? {} : item.inbound;
                for (const pattern of Object.keys(inbound)) {
                    const rule = (typeof inbound[pattern] === 'string') ? {service: inbound[pattern]} : inbound[pattern];
                    if (rule.service !== '*') {
                        continue;
                    }
                    for (const host of own.filter(v => (door_rule_written(inbound, v) === pattern))) {
                        out.push({machine: item.name, title: item.title || item.name, pattern, host});
                    }
                }
            }
            return out;
        },
        // Its address once the new name is saved: one made of its name follows it
        host_after: function () {
            const old_label = this.app.name.replace(/_/g, '-');
            const new_label = this.name.replace(/_/g, '-');
            return ((new_label !== '') && this.host.startsWith(`${old_label}.`)) ? `${new_label}${this.host.slice(old_label.length)}` : this.host;
        },
        machines: function () {
            return this.remotes.map(v => ({value: v.name, label: v.title || v.name}));
        },
        // What may stand in front of a new address: any other service, the one called authwall
        // first
        guards: function () {
            const others = this.names.filter(v => v !== this.app.name);
            return others.filter(v => v === WALL_NAME).concat(others.filter(v => v !== WALL_NAME));
        },
        fresh_host: function () {
            return this.fresh.host.toLowerCase().replace(/^[a-z]+:\/\//, '').replace(/\/.*$/, '');
        },
        // Why the new address cannot be written as it stands, '' while it can or none is typed; one
        // taken away here may be given again
        fresh_wrong: function () {
            const host = this.fresh_host;
            if (host === '') {
                return '';
            }
            if (/^[a-z0-9*][a-z0-9.-]*\.[a-z0-9-]+$/.test(host) === false) {
                return `${host} is no address: a name such as notes.example.com`;
            }
            if (this.fresh.machine === '') {
                return 'Pick the machine whose door answers it';
            }
            return this.is_gone({machine: this.fresh.machine, host}) ? '' : door_name_taken(this.remotes, this.fresh.machine, host);
        },
        socket_default: function () {
            return (this.where === '') ? `${this.folder}/sockets/${this.current}.sock` : `~/${this.current}.sock`;
        },
        socket_changed: function () {
            return (this.app.socket !== null) && ((this.where !== this.where_was) || (this.socket !== this.socket_was));
        },
        // The wall it will stand behind: its own pick, or else the one Apps puts in front of every
        // app; null for none
        wall: function () {
            if (this.pick !== '') {
                return this.pick;
            }
            return this.from_apps ? this.app.auth : null;
        },
        // Its wall is the one Apps puts in front of every app, not a box of its own
        from_apps: function () {
            return (this.app.auth_from === 'apps');
        },
        changed: function () {
            return (this.name !== this.current) || (this.pick !== this.pick_was) || (this.gone.length > 0) || (this.fresh_host !== '') || this.socket_changed;
        },
    },
    watch: {
        // A new address goes through the door that answers most names already, the one that is the
        // front of these machines, and behind authwall where there is one
        'fresh.host': function (now, was) {
            if ((was === '') && (now !== '') && (this.fresh.machine === '')) {
                this.fresh.machine = front_of(this.remotes);
                this.fresh.auth = this.guards.includes(WALL_NAME) ? WALL_NAME : '';
            }
        },
        // Another app's page, gone to from this one's; a rename saved here is this one still
        'app.name': function (name) {
            if (name !== this.current) {
                Object.assign(this, {note: '', bad: false}, form_from(this.app));
            }
        },
    },
    methods: {
        // Whether Save takes an address away: the rows are made anew each time the page hears how
        // everything stands, so one is known by its machine and its name
        is_gone: function (row) {
            return this.gone.some(v => (v.machine === row.machine) && (v.host === row.host));
        },
        drop: function (row) {
            this.gone.push({machine: row.machine, host: row.host});
        },
        keep: function (row) {
            this.gone = this.gone.filter(v => (v.machine !== row.machine) || (v.host !== row.host));
        },
        // How an address is reached, or that Save takes it away
        says_of: function (row) {
            if (this.is_gone(row)) {
                return 'goes when you save';
            }
            const behind = this.behind_of(row);
            return `through ${row.title}${(behind === null) ? '' : ` · behind ${behind}`}${row.off ? ' · set aside' : ''}`;
        },
        // The wall an address is behind as it will be: the app's own, or the one Apps puts in
        // front of every app, or else the address's own
        behind_of: function (row) {
            return (this.wall !== null) ? this.wall : row.auth;
        },
        report: function (note, bad) {
            this.note = note;
            this.bad = bad;
        },
        save: async function () {
            if ((this.changed === false) || this.busy) {
                return;
            }
            const host = this.fresh_host;
            if (this.fresh_wrong !== '') {
                this.report(this.fresh_wrong, true);
                return;
            }
            this.busy = true;
            this.report('', false);
            const name = this.name;
            try {
                if ((name !== this.current) || (this.pick !== this.pick_was)) {
                    await this.service_write(name);
                    this.current = name;
                    this.pick_was = this.pick;
                }
                if (this.socket_changed) {
                    await this.socket_write();
                    this.where_was = this.where;
                    this.socket_was = this.socket;
                }
                // The rules each machine loses and gains, written machine by machine
                const machines = new Set(this.gone.map(v => v.machine));
                if (host !== '') {
                    machines.add(this.fresh.machine);
                }
                for (const machine of machines) {
                    const gone = this.gone.filter(v => v.machine === machine).map(v => v.host);
                    // Behind its own wall, a new address is behind it too, and stays so if the pick
                    // is cleared one day
                    const fresh = Object.assign({}, this.fresh, (this.pick !== '') ? {auth: this.pick} : {});
                    const problem = await door_rules_write(machine, function (inbound) {
                        for (const item of gone) {
                            delete inbound[item];
                        }
                        if ((host !== '') && (fresh.machine === machine)) {
                            inbound[host] = door_rule_value(name, false, fresh.auth);
                        }
                    });
                    if (problem !== null) {
                        throw new Error(problem);
                    }
                }
            }
            catch (error) {
                this.busy = false;
                this.report(error.message, true);
                this.$emit('saved', this.current);
                return;
            }
            this.busy = false;
            this.gone = [];
            this.fresh = {host: '', machine: '', auth: ''};
            this.report(`${name} is saved`, false);
            this.$emit('saved', name);
        },
        // An app on a socket's new place or file, under the name it has now; one left empty is
        // the one named after it there
        socket_write: async function () {
            const socket = (this.socket === '') ? this.socket_default : this.socket;
            const answer = await fetch(`/api/v1/apps/${encodeURIComponent(this.current)}/socket`, {method: 'PUT', body: JSON.stringify({socket, remote: this.where})});
            if (answer.ok === false) {
                throw new Error((await answer.json().catch(() => ({}))).error || `serviceman answered ${answer.status}`);
            }
        },
        // The service as the config has it, under its new name and behind its wall or not: on a
        // rename serviceman moves its files, the address made of its name, its door rules, its
        // secrets and its tokens with it
        service_write: async function (name) {
            const loaded = await fetch('/api/v1/config', {cache: 'no-store'}).then(v => v.json());
            const entry = (JSON.parse(loaded.text).services || []).find(v => v.name === this.current);
            if (entry === undefined) {
                throw new Error(`${this.current} is not in the config any more`);
            }
            const service = Object.assign({}, entry, {name});
            if (this.pick !== '') {
                service.auth = this.pick;
            }
            else {
                delete service.auth;
            }
            const answer = await fetch(`/api/v1/services/${encodeURIComponent(this.current)}`, {method: 'PUT', body: JSON.stringify({service})});
            if (answer.ok === false) {
                throw new Error((await answer.json().catch(() => ({}))).error || `serviceman answered ${answer.status}`);
            }
        },
    },
};

// What the page starts from, as the app is now
//     current   its name in the config, the new one once a rename is in: a Save that stopped after
//               it does not rename twice
//     gone      the public addresses taken away, [{machine, host}], written on Save
//     fresh     the one being added
//     where     an app on a socket's place, and socket its file, as its card says them
//     pick      the wall of its own, as the list says it now, '' for none; one Apps puts in front
//               of every app is not its own, and is not written into it
function form_from(app)
{
    const where = ((app.socket === null) || (app.remotes.length === 0)) ? '' : app.remotes[0];
    const socket = (app.socket === null) ? '' : app.socket_said;
    const pick = ((app.auth === null) || (app.auth === undefined) || (app.auth_from === 'apps')) ? '' : app.auth;
    return {name: app.name, current: app.name, gone: [], fresh: {host: '', machine: '', auth: ''}, where, socket, where_was: where, socket_was: socket, pick, pick_was: pick};
}

// The machine whose door answers the most names: the front of the others
function front_of(remotes)
{
    let out = '';
    let most = -1;
    for (const item of remotes) {
        const count = Object.keys(((item.inbound === undefined) || (item.inbound === null)) ? {} : item.inbound).length;
        if (count > most) {
            out = item.name;
            most = count;
        }
    }
    return out;
}

export default app_settings;
