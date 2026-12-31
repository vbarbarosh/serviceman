import CATEGORIES from './categories.js';
import control_call from './control_call.js';
import data_table from './data_table.js';
import format_ms_ago from './format_ms_ago.js';
import name_cell from './name_cell.js';
import page_head from './page_head.js';
import page_under from './page_under.js';
import state_pill from './state_pill.js';
import token_form from './token_form.js';
import token_history from './token_history.js';
import token_lines from './token_lines.js';
import token_machines_said from './token_machines_said.js';
import token_made from './token_made.js';
import token_sections_said from './token_sections_said.js';
import token_words from './token_words.js';
import tokens_aside_said from './tokens_aside_said.js';
import under_page from './under_page.js';

// The tokens of the control door: each one for an agent or a program, with the machines it
// sees and what it may do with them. A token can be copied once, when it is made or given a new
// value by a rotation; only its hash is kept. Its own page is what it was used for, and Change
// what it may do. One revoked leaves its page and its history, for as long as that is kept.
const tokens_form = {
    template: `
<article id="detail" class="list form">
    <page-head category="tokens" :count="(known ? tokens.length : null)">
        <template #acts>
            <button type="button" class="primary" @click="click_new_token"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>New token</button>
        </template>
    </page-head>
    <p class="card muted tk-row tk-owner">
        <span>This page is signed in with the owner's token, which <code>bin/owner-token</code> prints.<template v-if="(owner_token_file !== null)"> Should it leak, delete <code>{{ owner_token_file }}</code> and restart serviceman: a new one is made, and every page signs in again.</template></span>
        <button type="button" @click="sign_out">Sign out</button>
    </p>

    <token-made v-if="(made !== null)" v-bind="made" :socket="socket" :port="port"/>
    <p v-if="(note !== '')" :class="(bad ? 'bad' : 'muted')">{{ note }}</p>
    <data-table :columns="columns" :rows="tokens_shown" :rows_all="tokens_all" :known="known" :trouble="trouble" row_key="id" :row_class="(v => ((v.revoked_at === null) ? [] : 'dim'))" :under="[]" :acts="(v => (v.revoked_at === null))" :note="note" :note_bad="bad" framed :total="tokens.length" :foot="foot" :empty_icon="TOKENS_ICON" empty_title="No tokens yet" empty="A token lets an agent or a program use this serviceman with the rights you give it, on the machines you name." @again="load">
        <template #tools>
            <input v-model.trim="filter" type="search" placeholder="Find a token" aria-label="Find a token by its label or its machines" spellcheck="false">
            <span class="dt-chips">
                <button v-for="chip of chips" :key="chip.value" type="button" class="chip" :class="{on: (chip.value === show)}" @click="show = chip.value">
                    {{ chip.label }}
                    <span class="muted">{{ chip.count }}</span>
                </button>
            </span>
        </template>
        <template #empty_act><button type="button" class="primary" @click="click_new_token"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>New token</button></template>
        <template #cell="{row, column, more}">
            <name-cell v-if="(column.key === 'label')" :icon="TOKENS_ICON" :name="row.label" :line="used_text(row)"/>
            <state-pill v-else-if="(column.key === 'state')" tone="idle" :text="('revoked ' + ago_said(row.revoked_at))"/>
            <span v-else-if="(column.key === 'machines')">{{ token_machines_said(row) }}</span>
            <token-lines v-else-if="((column.key === 'rights') && more)" :token="row"/>
            <span v-else-if="(column.key === 'rights')" class="muted"><template v-for="(section, index) of token_sections_said(row)" :key="section.value">{{ (index > 0) ? ' · ' : '' }}<token-words :parts="section.brief"/></template></span>
        </template>
        <template #details="{row}">
            <div>
                <dt>Made</dt>
                <dd>{{ date_said(row.made_at) }}<span class="muted"> · {{ ago_said(row.made_at) }}</span></dd>
            </div>
            <div v-if="(row.rotated_at !== null)">
                <dt>Rotated</dt>
                <dd>{{ date_said(row.rotated_at) }}<span class="muted"> · {{ ago_said(row.rotated_at) }}</span></dd>
            </div>
        </template>
        <template #actions="{row, ask}">
            <button type="button" @click="click_change(row)">Change…</button>
            <button type="button" :disabled="busy" @click="ask('Rotate ' + row.label + '? It gets a new value with the same rights, and the one it has now stops working at once.', 'Rotate', () => rotate(row))">Rotate…</button>
            <button type="button" class="danger" :disabled="busy" @click="ask('Revoke ' + row.label + '? It stops working at once: whoever uses it is refused, what it holds open is cut, and the forwards it asked for are set aside.', 'Revoke', () => revoke(row))">Revoke…</button>
        </template>
        <template #page="{row}">
            <token-made v-if="((made !== null) && (made_id === row.id))" v-bind="made" :socket="socket" :port="port"/>
            <token-history :key="row.id" :token="row" @used="used(row, $event)"/>
            <under-page v-if="(row.revoked_at === null)" :at="[row.id, 'change']" name="Change">
                <token-form :key="row.id" :token="row" :remotes="remotes" :services="services" :services_on="services_on" @cancel="leave" @saved="saved"/>
            </under-page>
            <under-page v-else :at="[row.id, 'change']" name="Change" lost :trouble="(row.label + ' is revoked: there is nothing to change in it any more.')"/>
        </template>
    </data-table>
    <!-- The machines and the apps it offers come with the list -->
    <under-page :at="['new']" name="New token" :trouble="(known ? '' : trouble)" @open="made = null">
        <token-form :remotes="remotes" :services="services" :services_on="services_on" @cancel="leave" @made="made_read"/>
    </under-page>
</article>
`,
    components: {'data-table': data_table, 'name-cell': name_cell, 'page-head': page_head, 'state-pill': state_pill, 'token-form': token_form, 'token-history': token_history, 'token-lines': token_lines, 'token-made': token_made, 'token-words': token_words, 'under-page': under_page},
    data: function () {
        return {
            TOKENS_ICON: CATEGORIES.find(v => v.key === 'tokens').icon,
            // The find box and the chip picked: all, used, unused, revoked
            filter: '',
            show: 'all',
            // Those that work, and those revoked whose history is kept
            tokens: [],
            revoked: [],
            known: false,
            trouble: '',
            remotes: [],
            // The app folders a versions right can be kept to, and the machine each is on
            services: [],
            services_on: {},
            socket: null,
            port: null,
            owner_token_file: null,
            // The token just made or rotated, the one time it can be copied: {label, token}, and
            // its id, for its own page
            made: null,
            made_id: null,
            busy: false,
            bad: false,
            note: '',
        };
    },
    computed: {
        // Its label over when it was last used, its machines, its rights: a few words of each section,
        // and on its own page a sentence of each; on a phone the rights a line of their own
        columns: function () {
            return [
                {key: 'label', label: 'Label'},
                {key: 'state', label: 'State', phone: 'state', hide: v => (v.revoked_at === null)},
                {key: 'machines', label: 'Machines', fold: 3},
                {key: 'rights', label: 'Rights', fold: 2, wraps: true, phone: 'row'},
            ];
        },
        tokens_all: function () {
            return this.tokens.concat(this.revoked);
        },
        // Those revoked have a chip once there is one: they are among no other
        chips: function () {
            const used = this.tokens.filter(v => v.used_at !== null).length;
            return [
                {value: 'all', label: 'All', count: this.tokens.length},
                {value: 'used', label: 'Used', count: used},
                {value: 'unused', label: 'Not used yet', count: this.tokens.length - used},
            ].concat((this.revoked.length === 0) ? [] : [{value: 'revoked', label: 'Revoked', count: this.revoked.length}]);
        },
        // The tokens the chips and the find box leave
        tokens_shown: function () {
            const wanted = this.filter.toLowerCase();
            return ((this.show === 'revoked') ? this.revoked : this.tokens).filter(function (item) {
                if (((this.show === 'used') && (item.used_at === null)) || ((this.show === 'unused') && (item.used_at !== null))) {
                    return false;
                }
                return (wanted === '') || `${item.label} ${token_machines_said(item)}`.toLowerCase().includes(wanted);
            }, this);
        },
        // The footer: how many, and how many were used
        foot: function () {
            const used = this.tokens.filter(v => v.used_at !== null).length;
            return [{text: `${this.tokens.length} ${(this.tokens.length === 1) ? 'token' : 'tokens'}`, tone: ''}, {text: `${used} used`, tone: ''}];
        },
    },
    methods: {
        token_machines_said,
        token_sections_said,
        load: async function () {
            this.trouble = '';
            try {
                const loaded = await control_call('/api/v1/tokens', 'GET');
                this.tokens = loaded.tokens;
                this.revoked = loaded.revoked;
                this.remotes = loaded.remotes;
                this.services = loaded.services;
                this.services_on = loaded.services_on;
                this.socket = loaded.socket;
                this.port = loaded.port;
                this.owner_token_file = loaded.owner_token_file;
                this.known = true;
            }
            catch (error) {
                this.trouble = `The tokens could not be read: ${error.message}`;
            }
        },
        used_text: function (item) {
            return (item.used_at === null) ? 'not used yet' : `used ${this.ago_said(item.used_at)}`;
        },
        ago_said: function (at) {
            return format_ms_ago(Date.now() - Date.parse(at));
        },
        date_said: function (at) {
            return new Date(at).toLocaleDateString('en-GB', {day: 'numeric', month: 'long', year: 'numeric'});
        },
        click_new_token: function () {
            page_under.open(['new'], 'New token');
        },
        // Used while its page is open: its head says so too. A value it had before the one it has
        // now does not count, as serviceman counts it
        used: function (item, at) {
            if ((at !== null) && ((item.rotated_at === null) || (at >= item.rotated_at))) {
                item.used_at = at;
            }
        },
        click_change: function (item) {
            page_under.open([item.id, 'change'], 'Change');
        },
        leave: function () {
            page_under.leave();
        },
        // Changed: back on its page, where what became of its forwards is said
        saved: async function (loaded) {
            page_under.leave();
            this.bad = false;
            this.note = `${loaded.item.label} is saved${tokens_aside_said(loaded)}`;
            await this.load();
        },
        // A new value, shown to copy: over the list for a token just made, whose form is done with
        made_read: async function (loaded) {
            this.made = {label: loaded.item.label, token: loaded.token, rights: loaded.item.rights};
            this.made_id = loaded.item.id;
            page_under.leave();
            await this.load();
        },
        rotate: async function (item) {
            const loaded = await this.call(`/api/v1/tokens/${item.id}/rotate`, 'POST');
            if (loaded === null) {
                return;
            }
            this.made = {label: loaded.item.label, token: loaded.token, rights: loaded.item.rights};
            this.made_id = item.id;
            await this.load();
        },
        revoke: async function (item) {
            const loaded = await this.call(`/api/v1/tokens/${item.id}`, 'DELETE');
            if (loaded === null) {
                return;
            }
            this.note = `${item.label} is revoked${tokens_aside_said(loaded)}`;
            if (this.made_id === item.id) {
                this.made = null;
            }
            await this.load();
        },
        // One request of a row's: its answer, or null with what went wrong said on the page
        call: async function (url, method) {
            this.busy = true;
            this.bad = false;
            this.note = '';
            try {
                return await control_call(url, method);
            }
            catch (error) {
                this.bad = true;
                this.note = error.message;
                return null;
            }
            finally {
                this.busy = false;
            }
        },
        sign_out: async function () {
            await fetch('/api/v1/session', {method: 'DELETE'});
            window.location.reload();
        },
    },
    created: function () {
        this.load();
    },
};

export default tokens_form;
