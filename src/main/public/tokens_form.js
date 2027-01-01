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
import token_machines_said from './token_machines_said.js';
import token_made from './token_made.js';
import token_sections_said from './token_sections_said.js';
import token_words from './token_words.js';
import tokens_aside_said from './tokens_aside_said.js';
import under_page from './under_page.js';

// The tokens of the control door: each one for an agent or a program, with the remotes it
// sees and what it may do with them. A token can be copied once, when it is made or given a new
// value by a rotation; only its hash is kept. On its own page is what it may do, changed there, and
// what it was used for. One revoked leaves its page and its history, for as long as that is kept.
const tokens_form = {
    template: `
<article id="detail" class="list form">
    <page-head category="tokens" :count="(known ? tokens.length : null)">
        <template #acts>
            <button type="button" class="primary" @click="click_new_token"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>New token</button>
        </template>
    </page-head>
    <p class="card muted tk-row tk-owner">
        <span>
            <span class="value-line">Signed in with the owner token: <code>bin/owner-token</code></span>
            <span v-if="(owner_token_file !== null)" class="value-line">If leaked: delete <code>{{ owner_token_file }}</code>, restart serviceman. Signs everyone out</span>
        </span>
        <button type="button" @click="sign_out">Sign out</button>
    </p>

    <token-made v-if="(made !== null)" v-bind="made" :socket="socket" :port="port"/>
    <p v-if="(note !== '')" :class="(bad ? 'bad' : 'muted')">{{ note }}</p>
    <data-table :columns="columns" :rows="tokens_shown" :rows_all="tokens_all" :known="known" :trouble="trouble" row_key="id" :row_class="(v => ((v.revoked_at === null) ? [] : 'dim'))" :under="[]" :page_facts="false" :acts="(v => (v.revoked_at === null))" :note="note" :note_bad="bad" framed :total="tokens.length" :foot="foot" :empty_icon="TOKENS_ICON" empty_title="No tokens" @again="load">
        <template #tools>
            <input v-model.trim="filter" type="search" placeholder="Filter" aria-label="Filter" spellcheck="false">
            <span class="dt-chips">
                <button v-for="chip of chips" :key="chip.value" type="button" class="chip" :class="{on: (chip.value === show)}" @click="show = chip.value">
                    {{ chip.label }}
                    <span class="muted">{{ chip.count }}</span>
                </button>
            </span>
        </template>
        <template #empty_act><button type="button" class="primary" @click="click_new_token"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>New token</button></template>
        <template #cell="{row, column, more}">
            <name-cell v-if="(column.key === 'label')" :icon="TOKENS_ICON" :name="row.label" :line="(more ? head_text(row) : used_text(row))"/>
            <state-pill v-else-if="(column.key === 'state')" tone="idle" :text="('revoked ' + ago_said(row.revoked_at))"/>
            <span v-else-if="(column.key === 'machines')"><span v-for="name of machines_of(row)" :key="name" class="value-line">{{ name }}</span></span>
            <span v-else-if="(column.key === 'rights')" class="muted"><span v-for="section of token_sections_said(row)" :key="section.value" class="value-line"><token-words :parts="section.brief"/></span></span>
        </template>
        <template #actions="{row, ask}">
            <button type="button" :disabled="busy" @click="ask('Rotate ' + row.label + '? The old value stops working at once', 'Rotate', () => rotate(row))">Rotate…</button>
            <button type="button" class="danger" :disabled="busy" @click="ask('Revoke ' + row.label + '? Connections are cut, forwards disabled', 'Revoke', () => revoke(row))">Revoke…</button>
        </template>
        <template #page="{row}">
            <token-made v-if="((made !== null) && (made_id === row.id))" v-bind="made" :socket="socket" :port="port"/>
            <token-form :key="row.id" :token="row" :remotes="remotes" :services="services" :services_on="services_on" @saved="saved">
                <token-history :token="row" @used="used(row, $event)"/>
            </token-form>
        </template>
    </data-table>
    <!-- The remotes and the apps it offers come with the list -->
    <under-page :at="['new']" name="New token" :trouble="(known ? '' : trouble)" @open="made = null">
        <token-form :remotes="remotes" :services="services" :services_on="services_on" @cancel="leave" @made="made_read"/>
    </under-page>
</article>
`,
    components: {'data-table': data_table, 'name-cell': name_cell, 'page-head': page_head, 'state-pill': state_pill, 'token-form': token_form, 'token-history': token_history, 'token-made': token_made, 'token-words': token_words, 'under-page': under_page},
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
            // The app folders a versions right can be kept to, and the remote each is on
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
        // Its label over when it was last used, its remotes, its rights: a few words of each section,
        // on a phone a line of their own
        columns: function () {
            return [
                {key: 'label', label: 'Label'},
                {key: 'state', label: 'Status', room: 22, phone: 'state', hide: v => (v.revoked_at === null)},
                {key: 'machines', label: 'Remotes', room: 20, fold: 3},
                {key: 'rights', label: 'Rights', room: 44, fold: 2, wraps: true, phone: 'row'},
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
                {value: 'unused', label: 'Unused', count: this.tokens.length - used},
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
        // Whether the address is /tokens/<id>/change
        is_change_asked: function () {
            return (page_under.at.length === 2) && (page_under.at[1] === 'change');
        },
    },
    watch: {
        // A token is changed on its page: an address kept from elsewhere leads there
        is_change_asked: {
            immediate: true,
            handler: function (is_asked) {
                if (is_asked) {
                    page_under.replace([page_under.at[0]]);
                }
            },
        },
    },
    methods: {
        token_sections_said,
        // Its remotes, a line each, or one line for all of them, or none
        machines_of: function (item) {
            return (item.remotes.includes('*') || (item.remotes.length === 0)) ? [token_machines_said(item)] : item.remotes;
        },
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
                this.trouble = `Failed to load tokens: ${error.message}`;
            }
        },
        used_text: function (item) {
            return (item.used_at === null) ? 'never used' : `used ${this.ago_said(item.used_at)}`;
        },
        // ...and in the head of its page since when there is one, a date a line
        head_text: function (item) {
            const facts = [this.used_text(item), `created ${this.date_said(item.made_at)}`];
            return facts.concat((item.rotated_at === null) ? [] : [`rotated ${this.date_said(item.rotated_at)}`]).join('\n');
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
        leave: function () {
            page_under.leave();
        },
        // Changed on its page, which says so and stays: the list and the page's head have it anew
        saved: async function () {
            this.note = '';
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
            this.note = `${item.label} revoked${tokens_aside_said(loaded)}`;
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
