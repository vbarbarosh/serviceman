import CATEGORIES from './categories.js';
import control_call from './control_call.js';
import data_table from './data_table.js';
import format_ms_ago from './format_ms_ago.js';
import name_cell from './name_cell.js';
import page_head from './page_head.js';
import page_under from './page_under.js';
import token_form from './token_form.js';
import token_machines_said from './token_machines_said.js';
import token_made from './token_made.js';
import token_sections_said from './token_sections_said.js';
import tokens_aside_said from './tokens_aside_said.js';
import under_page from './under_page.js';

// The tokens of the control door: each one for an agent or a program, with the machines it
// sees and what it may do with them. A token can be copied once, when it is made or given a new
// value by a rotation; only its hash is kept. Its own page is what it may do, changed in place.
const tokens_form = {
    template: `
<article id="detail" class="list form">
    <page-head category="tokens" :count="tokens.length">
        <template #acts>
            <button type="button" class="primary" @click="click_new_token"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>New token</button>
        </template>
        <template #how>
            <p>Each one lets an agent or a program do what you give it below with the machines it names, through the control socket, with <code>Authorization: Bearer &lt;token&gt;</code>. It never touches the secrets, another machine, the config but the forwards its forwards right writes between its machines and the apps of files its apps right sends, or a service but the one its versions right sends a new version to.</p>
        </template>
    </page-head>
    <p class="card muted tk-row tk-owner">
        <span>This page is signed in with the owner's token, which <code>bin/owner-token</code> prints.<template v-if="(owner_token_file !== null)"> Should it leak, delete <code>{{ owner_token_file }}</code> and restart serviceman: a new one is made, and every page signs in again.</template></span>
        <button type="button" @click="sign_out">Sign out</button>
    </p>

    <token-made v-if="(made !== null)" v-bind="made" :socket="socket" :port="port"/>
    <p v-if="(note !== '')" :class="(bad ? 'bad' : 'muted')">{{ note }}</p>
    <data-table :columns="columns" :rows="tokens_shown" :rows_all="tokens" :known="known" row_key="id" :under="[]" :page_facts="false" :note="note" :note_bad="bad" framed :total="tokens.length" :foot="foot" :empty_icon="TOKENS_ICON" empty_title="No tokens yet" empty="A token lets an agent or a program use this serviceman with the rights you give it, on the machines you name.">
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
        <template #cell="{row, column}">
            <name-cell v-if="(column.key === 'label')" :icon="TOKENS_ICON" :name="row.label" :line="used_text(row)"/>
            <span v-else-if="(column.key === 'machines')">{{ token_machines_said(row) }}</span>
            <span v-else-if="(column.key === 'rights')" class="muted"><template v-for="(part, index) of sections_of(row)" :key="part.value">{{ (index > 0) ? ' · ' : '' }}{{ part.said }}<template v-if="((part.value === 'files') && (row.folders.length > 0))"> in <code>{{ row.folders.join(', ') }}</code></template><template v-if="((part.value === 'apps') && (row.services.length > 0))">{{ (part.level === 'fine') ? '' : ', versions' }} of <code>{{ row.services.join(', ') }}</code></template><template v-if="((part.value === 'apps') && row.apps_own)">, only the apps it makes<template v-if="(row.apps.length > 0)">: <code>{{ row.apps.join(', ') }}</code></template><template v-else>, none yet</template></template></template></span>
        </template>
        <template #actions="{row, ask}">
            <button type="button" :disabled="busy" @click="ask('Rotate ' + row.label + '? It gets a new value with the same rights, and the one it has now stops working at once.', 'Rotate', () => rotate(row))">Rotate…</button>
            <button type="button" class="danger" :disabled="busy" @click="ask('Revoke ' + row.label + '? It stops working at once: whoever uses it is refused, what it holds open is cut, and the forwards it asked for are set aside.', 'Revoke', () => revoke(row))">Revoke…</button>
        </template>
        <template #page="{row}">
            <token-made v-if="((made !== null) && (made_id === row.id))" v-bind="made" :socket="socket" :port="port"/>
            <token-form :key="row.id" :token="row" :remotes="remotes" :services="services" @cancel="leave" @saved="load"/>
        </template>
    </data-table>
    <under-page :at="['new']" name="New token" @open="made = null">
        <token-form :remotes="remotes" :services="services" @cancel="leave" @made="made_read"/>
    </under-page>
</article>
`,
    components: {'data-table': data_table, 'name-cell': name_cell, 'page-head': page_head, 'token-form': token_form, 'token-made': token_made, 'under-page': under_page},
    data: function () {
        return {
            TOKENS_ICON: CATEGORIES.find(v => v.key === 'tokens').icon,
            // The find box and the chip picked: all, used, unused
            filter: '',
            show: 'all',
            tokens: [],
            known: false,
            remotes: [],
            // The app folders a versions right can be kept to
            services: [],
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
        // Its label over when it was last used, its machines, its rights; on a phone the rights
        // a line of their own
        columns: function () {
            return [
                {key: 'label', label: 'Label'},
                {key: 'machines', label: 'Remotes', fold: 3},
                {key: 'rights', label: 'Rights', fold: 2, wraps: true, phone: 'row'},
            ];
        },
        chips: function () {
            const used = this.tokens.filter(v => v.used_at !== null).length;
            return [
                {value: 'all', label: 'All', count: this.tokens.length},
                {value: 'used', label: 'Used', count: used},
                {value: 'unused', label: 'Not used yet', count: this.tokens.length - used},
            ];
        },
        // The tokens the chips and the find box leave
        tokens_shown: function () {
            const wanted = this.filter.toLowerCase();
            return this.tokens.filter(function (item) {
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
        sections_of: token_sections_said,
        load: async function () {
            const body = await control_call('/api/v1/tokens', 'GET');
            this.tokens = body.tokens;
            this.remotes = body.remotes;
            this.services = body.services;
            this.socket = body.socket;
            this.port = body.port;
            this.owner_token_file = body.owner_token_file;
            this.known = true;
        },
        used_text: function (item) {
            if (item.used_at === null) {
                return 'not used yet';
            }
            return `used ${format_ms_ago(Date.now() - Date.parse(item.used_at))}`;
        },
        click_new_token: function () {
            page_under.open(['new'], 'New token');
        },
        leave: function () {
            page_under.leave();
        },
        // A new value, shown to copy: over the list for a token just made, whose form is done with
        made_read: async function (loaded) {
            this.made = {label: loaded.item.label, token: loaded.token};
            this.made_id = loaded.item.id;
            page_under.leave();
            await this.load();
        },
        rotate: async function (item) {
            const loaded = await this.call(`/api/v1/tokens/${item.id}/rotate`, 'POST');
            if (loaded === null) {
                return;
            }
            this.made = {label: loaded.item.label, token: loaded.token};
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
