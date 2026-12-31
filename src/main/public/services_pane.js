import CATEGORIES from './categories.js';
import app_kind_of from './app_kind_of.js';
import app_tailnet_url from './app_tailnet_url.js';
import apps_every from './apps_every.js';
import apps_page_links from './apps_page_links.js';
import apps_search from './apps_search.js';
import control_call from './control_call.js';
import data_table from './data_table.js';
import format_ms from './format_ms.js';
import https_off_note from './https_off_note.js';
import https_off_of from './https_off_of.js';
import is_service_of from './is_service_of.js';
import name_cell from './name_cell.js';
import page_head from './page_head.js';
import page_under from './page_under.js';
import service_address from './service_address.js';
import service_cells from './service_cells.js';
import service_dot from './service_dot.js';
import service_drop from './service_drop.js';
import service_kind from './service_kind.js';
import service_machine_of from './service_machine_of.js';
import service_state_word from './service_state_word.js';
import service_trouble_said from './service_trouble_said.js';
import state_pill from './state_pill.js';
import storage_get from './storage_get.js';
import storage_set from './storage_set.js';

// Where this browser keeps which way the services are shown, cards or table
const VIEW_KEY = 'serviceman.services_view';

// Every service, in the kit's table card: as cards to open them (service_cells), or as a table to look
// after them, one row each: its name over its title or what is wrong, its kind, its machine, its
// address, its state as a pill; a click on a row opens its page. The find box and the state chips
// narrow either. What makes a new one the shortest way stands over them (service_drop), and what holds
// for every app at once is a button of the head's (apps_every).
//
// The find box takes the keys as navplace's does: a letter typed with no field focused goes to it, and
// while it finds something ↑ and ↓ move among those found and Enter opens the current one, as a click
// on it does.
const services_pane = {
    template: `
<component :is="(embedded ? 'div' : 'article')" :id="(embedded ? null : 'detail')" :class="(embedded ? 'item-list' : 'list apps-pane')">
    <template v-if="(embedded === false)">
    <page-head category="services" :count="services.length">
        <template #acts>
            <button type="button" :aria-expanded="String(every_open)" title="The page of every app, the wall in front of them, their ports on the tailnet" @click="every_open = (every_open === false)"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20h4L19.5 8.5a2.1 2.1 0 0 0-3-3L5 17z"/><path d="M13.5 6.5l4 4"/></svg>Settings</button>
            <button type="button" class="primary" @click="$emit('create')"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>New service</button>
        </template>
    </page-head>
    <https-off-note v-if="is_http_said" :https_off="https_off"/>
    <apps-every v-if="every_open" :state="state" @close="every_open = false" @saved="$emit('saved')" @walls="$emit('walls')"/>
    <service-drop v-if="(state !== null)" ref="drop" :state="state" @saved="$emit('saved')" @sending="sending = $event"/>
    </template>
    <data-table :columns="columns" :rows="rows" row_key="name" :row_class="(row => ((row.tone === '') ? [] : ('dt-' + row.tone)))" :on_row="(row => $emit('select', row.name))" :chosen="is_current" :limit="(as_cards ? services.length : null)" framed :title="(embedded ? ('Services on ' + ((place === null) ? remote : place.title)) : '')" :total="services_here.length" :foot="foot" :empty_icon="SERVICES_ICON" :empty_title="(embedded ? 'No service runs here yet' : 'No services yet')" :empty="(embedded ? 'Service here puts one on this machine: a docker image, an app folder or a program.' : 'Drop a page or a folder above, and it answers at an address of its own at once. New service adds the rest: a docker image, an app folder, a program, or an address that already runs.')">
        <template v-if="embedded" #head_acts><button type="button" class="link dt-head-act" @click="$emit('create')"><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>Service here</button></template>
        <template #tools>
            <input ref="search" v-model.trim="filter" type="search" :placeholder="(embedded ? 'Find a service' : 'Find a service; Enter opens it')" aria-label="Find a service by its name, address, image or machine" spellcheck="false" @input="current = 0">
            <span class="dt-chips">
                <button v-if="((place !== null) && (embedded === false))" type="button" class="chip on" title="Show the services of every machine again" @click="$emit('only', null)"><span class="dt-chip-name">on {{ place.title }}</span> ×</button>
                <button v-for="chip of chips" :key="chip.value" type="button" class="chip" :class="{on: (chip.value === show)}" @click="show = chip.value">
                    <span v-if="(chip.phase !== null)" class="dot" :class="chip.phase"/>
                    {{ chip.label }}
                    <span class="muted">{{ chip.count }}</span>
                </button>
            </span>
            <span v-if="(embedded === false)" class="seg apps-view" role="group" aria-label="How the services are shown">
                <button type="button" :class="{on: as_cards}" :aria-pressed="String(as_cards)" @click="click_view('cards')">Cards</button>
                <button type="button" :class="{on: (as_cards === false)}" :aria-pressed="String(as_cards === false)" @click="click_view('table')">Table</button>
            </span>
        </template>
        <template v-if="as_cards" #rows="shown">
            <service-cells :state="state" :rows="shown.rows" :current="current_now" :updates="updates" :sending="sending" @select="$emit('select', $event)" @update="github_update" @version="$refs.drop.pick_for($event)" @dropped="(transfer, name) => $refs.drop.dropped_on(transfer, name)"/>
        </template>
        <template #empty_act><button type="button" class="primary" @click="$emit('create')"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>{{ embedded ? 'Service here' : 'New service' }}</button></template>
        <template #cell="{row, column}">
            <name-cell v-if="(column.key === 'name')" :icon="row.icon" :name="row.name" :line="row.line" :tone="row.tone"/>
            <template v-else-if="(column.key === 'what')">{{ row.what }}</template>
            <span v-else-if="(column.key === 'machine')" :class="{'muted dt-none': (row.machine === '—')}">{{ row.machine }}</span>
            <template v-else-if="(column.key === 'address')">
                <a v-if="(row.host !== '')" class="dt-address" :href="row.url" target="_blank" rel="noopener">{{ row.host }}</a>
                <span v-else-if="(row.brought !== '')" class="muted" title="Its port, brought to these machines">→ {{ row.brought }}</span>
                <span v-else class="muted">no address</span>
                <span v-if="(row.more > 0)" class="tag">+{{ row.more }}</span>
            </template>
            <state-pill v-else-if="(column.key === 'state')" :tone="row.pill" :text="row.state"/>
        </template>
        <template v-if="(page_link !== null)" #foot_acts><span>every app on one page at <a class="dt-address" :href="page_link.href" target="_blank" rel="noopener">{{ page_link.text }}</a></span></template>
    </data-table>
</component>
`,
    components: {'apps-every': apps_every, 'data-table': data_table, 'https-off-note': https_off_note, 'name-cell': name_cell, 'page-head': page_head, 'service-cells': service_cells, 'service-drop': service_drop, 'state-pill': state_pill},
    // remote: the one machine the list is narrowed to, or null for all of them; embedded: the
    // table card alone, on that machine's page, titled with it and with Service here in its band
    // every: it opens with the settings of every app shown
    props: {
        state: {type: Object, default: null},
        remote: {type: String, default: null},
        embedded: {type: Boolean, default: false},
        every: {type: Boolean, default: false},
    },
    emits: ['create', 'only', 'saved', 'select', 'walls'],
    data: function () {
        // current: the one among those found that Enter opens; view_as: cards or table, as this browser
        // keeps it; every_open: the card of every app's settings is open; sending: files are on their
        // way to be an app; updates: how the last Update of each from GitHub went, by its name, {busy,
        // said, error}
        return {filter: '', show: 'all', current: 0, view_as: storage_get(VIEW_KEY) || 'cards', every_open: this.every, sending: false, updates: new Map(), SERVICES_ICON: CATEGORIES.find(v => v.key === 'services').icon};
    },
    computed: {
        services: function () {
            return (this.state === null) ? [] : this.state.services;
        },
        remotes: function () {
            return (this.state === null) ? [] : this.state.remotes;
        },
        place: function () {
            const found = this.remotes.find(v => v.name === this.remote);
            return (found === undefined) ? null : {name: found.name, title: found.title || found.name, tags: found.tags, serviceman_here: found.serviceman_here};
        },
        // What the machine carries, the way its card counts it
        services_here: function () {
            const place = this.place;
            if (place === null) {
                return this.services;
            }
            return this.services.filter(v => is_service_of(v, place));
        },
        chips: function () {
            const services = this.services_here;
            return [
                {value: 'all', label: 'All', phase: null, count: services.length},
                {value: 'running', label: 'Running', phase: 'running', count: services.filter(v => this.show_of(v) === 'running').length},
                {value: 'stopped', label: 'Asleep', phase: 'stopped', count: services.filter(v => this.show_of(v) === 'stopped').length},
                {value: 'attention', label: 'Needs you', phase: 'failed', count: services.filter(v => this.show_of(v) === 'attention').length},
            ];
        },
        // The table's columns, each that may fold with when, the address last; on a phone the
        // kind and the machine share a line, the address one of its own
        columns: function () {
            // On a machine's own page, every row is on it: no Machine column
            return [
                {key: 'name', label: 'Name'},
                {key: 'what', label: 'What', fold: 1},
                {key: 'machine', label: 'Remote', fold: 2},
                {key: 'address', label: 'Address', fold: 3, phone: 'row'},
                {key: 'state', label: 'Status', phone: 'state'},
            ].filter(v => (this.embedded === false) || (v.key !== 'machine'));
        },
        // The footer: how many, how many run, sleep, and need a look, of the machine's or all
        foot: function () {
            const services = this.services_here;
            const out = [{text: `${services.length} ${(services.length === 1) ? 'service' : 'services'}`, tone: ''}];
            const running = services.filter(v => this.show_of(v) === 'running').length;
            const asleep = services.filter(v => this.show_of(v) === 'stopped').length;
            const attention = services.filter(v => this.show_of(v) === 'attention').length;
            if (running > 0) {
                out.push({text: `${running} running`, tone: ''});
            }
            if (asleep > 0) {
                out.push({text: `${asleep} asleep`, tone: ''});
            }
            if (attention > 0) {
                out.push({text: `${attention} ${(attention === 1) ? 'needs' : 'need'} you`, tone: 'bad'});
            }
            return out;
        },
        // A machine's own page has its table alone
        as_cards: function () {
            return (this.embedded === false) && (this.view_as !== 'table');
        },
        // The cards by name, the table in the order the config lists them
        listed: function () {
            const services = this.services_here;
            return this.as_cards ? services.slice().sort((a, b) => (a.title || a.name).localeCompare(b.title || b.name)) : services;
        },
        // What the find box finds among those of the chip picked, as navplace's does (apps_search):
        // `found`, and `tops`, the first of every word, which Enter opens with the current one
        searched: function () {
            const services = this.listed.filter(v => (this.show === 'all') || (this.show_of(v) === this.show));
            const answer = apps_search(services.map(v => Object.assign({service: v}, this.words_of(v))), this.filter);
            return {found: answer.found.map(v => v.service), tops: answer.tops.map(v => v.service)};
        },
        rows: function () {
            return this.searched.found.map(v => this.row_of(v));
        },
        // The place among the rows of the one Enter opens, -1 while nothing is looked for
        current_now: function () {
            return (this.embedded || (this.filter === '')) ? -1 : Math.min(this.current, this.rows.length - 1);
        },
        https_off: function () {
            return (this.state === null) ? null : https_off_of(this.state);
        },
        // Said on top while any app has a tailnet link that opens over http
        is_http_said: function () {
            return (this.https_off !== null) && this.services.some(v => (app_tailnet_url(this.state, v.name) !== ''));
        },
        // The page of every app, as this computer opens it; null on a machine's own page
        page_link: function () {
            return (this.embedded || (this.state === null)) ? null : (apps_page_links(this.state)[0] || null);
        },
    },
    methods: {
        // What a service is found by: its title or its name, its kind and its machines, the address it
        // opens at; and, last, its other addresses and its image
        words_of: function (service) {
            const {host} = service_address(service, this.state);
            const remotes = service.remotes.concat(service_machine_of(service, this.remotes));
            return {
                name: service.title || service.name,
                words: [service_kind(service).word, app_kind_of(service), service.name].concat(remotes, remotes.map(v => this.remote_title(v))),
                address: host,
                more: service.publish.hosts.filter(v => (v !== host)).concat((service.image === null) ? [] : [service.image]),
            };
        },
        // The one chip a service is under: attention when something is wrong with it, whatever it
        // does; else its phase, running or stopped; '' for one on its way between them
        show_of: function (service) {
            if (service_trouble_said(service, this.remotes, this.state.now) !== '') {
                return 'attention';
            }
            return ['running', 'stopped'].includes(service.phase) ? service.phase : '';
        },
        row_of: function (service) {
            const {host, url} = service_address(service, this.state);
            const kind = service_kind(service);
            const trouble = service_trouble_said(service, this.remotes, this.state.now);
            const tone = (trouble !== '') ? 'bad' : ((service.doing !== null) ? 'warn' : '');
            const machine = this.machine_text(service);
            return {
                service,
                name: service.name,
                title: service.title || service.name,
                path: `/services/${encodeURIComponent(service.name)}`,
                icon: kind.icon,
                what: kind.word,
                machine,
                // The same on a card, by the machine's name
                on: service_machine_of(service, this.remotes) || machine,
                tone,
                line: trouble || this.line_of(service, tone),
                pill: {bad: 'bad', warn: 'busy'}[tone] || ((service.phase === 'running') ? 'run' : 'idle'),
                dot: service_dot(service, this.remotes),
                host,
                url,
                more: Math.max(0, service.publish.hosts.length - 1),
                // Where its port is brought, for a program with no address of its own
                brought: this.brought_text(service),
                type: service.type,
                state: service_state_word(service, this.remotes),
            };
        },
        // The line under the name of one that works: what it is doing, orange; else its title, or
        // one short line about now when it has none
        line_of: function (service, tone) {
            if ((tone === 'warn') && (service.progress_text !== null) && (service.progress_text !== '')) {
                return service.progress_text;
            }
            if ((service.title !== '') && (service.title !== null) && (service.title !== service.name)) {
                return service.title;
            }
            return this.detail_of(service);
        },
        // One short line about now: how many run, or when it goes to sleep
        detail_of: function (service) {
            if ((service.phase === 'running') && (service.policy.instances.max > 1)) {
                return `${service.instances_running} of ${service.policy.instances.max} instances`;
            }
            if ((service.phase === 'running') && (service.stop_in_ms !== null)) {
                return `sleeps in ${format_ms(service.stop_in_ms)}`;
            }
            if ((service.phase === 'running') && (service.uptime_ms !== null)) {
                return `up ${format_ms(service.uptime_ms)}`;
            }
            if ((service.phase === 'stopped') && (service.policy.start === 'on_demand')) {
                return 'starts on the first request';
            }
            return '';
        },
        // The machines a program's port is brought to by the forwards that are part of it
        brought_text: function (service) {
            const forwards = (this.state.forwards === undefined) ? [] : this.state.forwards.filter(v => v.service === service.name);
            const titles = forwards.map(v => (v.to.here ? 'this host' : this.remote_title(v.to.remote)));
            return titles.filter((title, index) => titles.indexOf(title) === index).join(', ');
        },
        // The machine it is on by its title; a tag as written; serviceman for what it keeps itself,
        // on none of these machines; a dash for an address that runs somewhere else
        machine_text: function (service) {
            const name = service_machine_of(service, this.remotes);
            if ((name === '') && (service.remotes.length === 0)) {
                return ((service.type === 'files') || (service.socket !== null)) ? 'serviceman' : '—';
            }
            const first = this.remote_title(name || service.remotes[0]);
            return (service.remotes.length < 2) ? first : `${first} +${service.remotes.length - 1}`;
        },
        remote_title: function (name) {
            const found = this.remotes.find(v => v.name === name);
            return (found === undefined) ? name : (found.title || found.name);
        },
        is_current: function (row) {
            return (this.current_now !== -1) && (row.name === this.rows[this.current_now].name);
        },
        click_view: function (view) {
            this.view_as = view;
            this.current = 0;
            storage_set(VIEW_KEY, view);
        },
        // One from GitHub taken again, as it is there now. How it goes is said on its card, where the
        // button is: a line over the cards would move it from under the pointer
        github_update: async function (service) {
            this.updates.set(service.name, {busy: true, said: 'updating…', error: ''});
            try {
                const done = await control_call(`/api/v1/apps/${encodeURIComponent(service.name)}/github`, 'PUT', {address: service.github});
                this.updates.set(service.name, {busy: false, said: (done.taken === false) ? 'nothing newer' : 'updated', error: ''});
            }
            catch (error) {
                this.updates.set(service.name, {busy: false, said: 'not updated', error: error.message});
            }

            // An app folder was stopped and started for it: its card says so beside how it went
            this.$emit('saved');
        },
        // A page open under the list, another field, a focused button or link keep their own keys
        keydown_page: function (event) {
            const {search} = this.$refs;
            if (event.isComposing || event.ctrlKey || event.metaKey || event.altKey || (search === undefined) || (search === null)) {
                return;
            }
            if (page_under.at.length > 0) {
                return;
            }
            const focused = document.activeElement;
            const elsewhere = (focused !== search) && (focused !== null) && (focused !== document.body);
            if (elsewhere && (/^(INPUT|TEXTAREA|SELECT|BUTTON|A)$/.test(focused.tagName) || focused.isContentEditable)) {
                return;
            }
            if (this.current_now !== -1) {
                if ((event.key === 'ArrowDown') || (event.key === 'ArrowUp')) {
                    event.preventDefault();
                    this.current = Math.max(0, Math.min(this.rows.length - 1, this.current_now + ((event.key === 'ArrowDown') ? 1 : -1)));
                    return;
                }
                if (event.key === 'Enter') {
                    event.preventDefault();
                    this.found_open();
                    return;
                }
            }

            // / is the page's own, for its find palette (serviceman.js)
            if ((event.key.length === 1) && (event.key !== '/') && (focused !== search)) {
                search.focus({preventScroll: true});
            }
        },
        // What one Enter opens, each as a click on it does: of the cards, the first of every word before
        // the last, then the current one, at their addresses; in the table, or with no address, the
        // current one's page
        found_open: function () {
            const row = this.rows[this.current_now];
            if ((this.as_cards === false) || (row.url === '')) {
                this.$emit('select', row.name);
                return;
            }
            const urls = this.searched.tops.slice(0, -1).map(v => service_address(v, this.state).url).concat([row.url]);
            for (const url of new Set(urls.filter(v => (v !== '')))) {
                window.open(url, '_blank', 'noopener');
            }
        },
    },
    mounted: function () {
        if (this.embedded === false) {
            document.addEventListener('keydown', this.keydown_page);
        }
    },
    unmounted: function () {
        document.removeEventListener('keydown', this.keydown_page);
    },
};

export default services_pane;
