import name_hue from './name_hue.js';
import service_version_waits from './service_version_waits.js';
import tailnet_link from './tailnet_link.js';
import to_clipboard from './to_clipboard.js';

// Services as cards, to open them: a click on one opens it at its address, in a tab of its own; one
// with no address opens its page. Its state and the machine it is on are said there, a lock before the
// address of one behind a wall, and its own port on the tailnet. Under them what is done to it most: a
// new version of a page or an app folder, picked or dropped on the card, Update for one from GitHub, its
// socket file to copy; and Details, its page, where everything else of it is.
//
//     rows      as services_pane makes them, each with its `service`
//     current   the card Enter opens, its place among the rows, or -1
//     updates   how the last Update of each went, by its name: a Map of {busy, said, error}
//     sending   files are on their way to serviceman: no more are taken meanwhile
//
// Emits: select(name), its page asked for; update(service); version(name), a new version to pick;
// dropped(transfer, name), one dropped on it
const service_cells = {
    template: `
<ul class="app-cells">
    <li v-for="(row, index) of rows" :key="row.name" :class="[{over: (over === row.name), current: (index === current)}, ((row.tone === '') ? '' : ('app-' + row.tone))]" @dragover="dragged_over($event, row.service)" @dragleave="dragged_off($event, row.name)" @drop="dropped_on($event, row.service)">
        <a class="app-cell" :href="(row.url || row.path)" :target="((row.url === '') ? null : '_blank')" rel="noopener" :title="((row.host === '') ? row.title : (row.title + ' · ' + row.host))" @click.exact="cell_click($event, row)">
            <span class="app-tile" :style="{'--hue': hue_of(row.name)}">{{ letter_of(row) }}</span>
            <b>{{ row.title }}</b>
            <span v-if="(row.host !== '')" class="muted app-host"><svg v-if="(row.service.auth !== null)" class="app-lock" viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.2" role="img" :aria-label="('behind ' + row.service.auth)"><title>{{ ('Behind ' + row.service.auth + ': every visitor signs in first') }}</title><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>{{ row.host }}</span>
            <span v-else class="muted">{{ ((row.brought === '') ? 'no address' : ('→ ' + row.brought)) }}</span>
            <span class="muted app-stands">
                <span :title="((row.tone === 'bad') ? row.line : null)"><span class="dot" :class="row.dot"></span>{{ update_of(row.name).said || row.state }}</span>
                <span v-if="(row.on !== '—')" class="app-on" :title="row.machine"><svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/></svg>{{ row.on }}</span>
            </span>
            <span v-if="(row.service.socket !== null)" class="muted app-host app-socket" :title="socket_place(row.service)">{{ row.service.socket_said }}</span>
        </a>
        <tailnet-link :state="state" :name="row.name"/>
        <div class="app-acts">
            <button v-if="(row.service.socket !== null)" type="button" :title="('Copy ' + row.service.socket_said + ', the file its app listens on')" @click="copy(row.service.socket_said)">{{ (copied === row.service.socket_said ? 'Copied' : 'Copy socket') }}</button>
            <button v-else-if="(row.service.github !== null)" type="button" :disabled="(update_of(row.name).busy || (service_version_waits(row.service, state.remotes) !== ''))" :title="update_title(row.service)" @click="$emit('update', row.service)">Update</button>
            <button v-else-if="takes_version(row.service)" type="button" :disabled="sending" :title="version_title(row.service)" @click="$emit('version', row.name)">New version…</button>
            <button type="button" :title="('How ' + row.name + ' stands, its logs, its settings, its files and its data')" @click="$emit('select', row.name)">Details</button>
        </div>
        <p v-if="(update_of(row.name).error !== '')" class="bad app-update-error">{{ update_of(row.name).error }}</p>
    </li>
</ul>
`,
    components: {'tailnet-link': tailnet_link},
    props: {
        state: {type: Object, required: true},
        rows: {type: Array, required: true},
        current: {type: Number, default: -1},
        updates: {type: Map, required: true},
        sending: {type: Boolean, default: false},
    },
    emits: ['dropped', 'select', 'update', 'version'],
    data: function () {
        // over: the service whose card a drop is over; copied: the text the last Copy put on the clipboard
        return {over: null, copied: null};
    },
    methods: {
        service_version_waits,
        // One with no address opens its page here, as its Details does
        cell_click: function (event, row) {
            if (row.url === '') {
                event.preventDefault();
                this.$emit('select', row.name);
            }
        },
        letter_of: function (row) {
            return Array.from(row.title)[0].toUpperCase();
        },
        hue_of: name_hue,
        // How its last Update went, all of it empty before one
        update_of: function (name) {
            return this.updates.get(name) || {busy: false, said: '', error: ''};
        },
        // An app's socket in the words the ready card says it in: data/sockets/va.sock on
        // serviceman's own side, ~/va.sock on laptop on a machine
        socket_place: function (service) {
            return (service.remotes.length === 0) ? service.socket_said : `${service.socket_said} on ${service.remotes[0]}`;
        },
        copy: async function (text) {
            if (await to_clipboard(text)) {
                this.copied = text;
            }
        },
        // A page and an app folder take a new version, a zip or a folder dropped on their card
        takes_version: function (service) {
            return (service.type === 'files') || (service.app_folder !== null);
        },
        version_title: function (service) {
            if (service.app_folder !== null) {
                return `A new version of ${service.name}: pick its .zip, or drop its zip or its folder on this card; its data/ stays as it is`;
            }
            return `A new version of ${service.name}: pick its .zip or its .html page, or drop a zip, a folder or a page on this card`;
        },
        update_title: function (service) {
            const what = `What is at ${service.github} now, in place of what ${service.name} has`;
            const waits = service_version_waits(service, this.state.remotes);
            if (waits !== '') {
                return waits;
            }
            return (service.type === 'files') ? what : `${what}: its data/ stays as it is`;
        },
        dragged_over: function (event, service) {
            if (this.takes_version(service)) {
                event.preventDefault();
                this.over = service.name;
            }
        },
        // A drag that leaves the card, not one that moves onto a part of it
        dragged_off: function (event, name) {
            if ((event.currentTarget.contains(event.relatedTarget) === false) && (this.over === name)) {
                this.over = null;
            }
        },
        // A card of a kind that takes no new version leaves the drop to the page around it
        dropped_on: function (event, service) {
            if (this.takes_version(service)) {
                event.preventDefault();
                event.stopPropagation();
                this.over = null;
                this.$emit('dropped', event.dataTransfer, service.name);
            }
        },
    },
};

export default service_cells;
