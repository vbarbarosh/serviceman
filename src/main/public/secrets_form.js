import CATEGORIES from './categories.js';
import control_call from './control_call.js';
import data_table from './data_table.js';
import name_cell from './name_cell.js';
import page_head from './page_head.js';
import page_under from './page_under.js';
import secret_form from './secret_form.js';
import secret_write from './secret_write.js';
import under_page from './under_page.js';

// Everything kept on this host, in one table: the library, what each service reads, and the
// variables kept for each program.
//
// A secret made on a service's page is that service's own — it cannot be read by anything else
// and cannot be reused. The library is the place to write a value down once and copy it into
// as many services as need it; copying happens here on the host, so a value never goes out to
// a page and back.
const secrets_form = {
    template: `
<article id="detail" class="list form">
    <page-head category="secrets" :count="(known ? rows.length : null)">
        <template #acts>
            <button type="button" class="primary" @click="click_new_secret"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>New secret</button>
        </template>
    </page-head>
    <p v-if="(note !== '')" :class="(bad ? 'bad' : 'muted')">{{ note }}</p>
    <data-table :columns="columns" :rows="rows_shown" :rows_all="rows" :known="known" :trouble="trouble" :row_key="row_key" :under="[]" :note="note" :note_bad="bad" framed :total="rows.length" :foot="foot" :empty_icon="SECRETS_ICON" empty_title="No secrets" @again="load">
        <template #tools>
            <input v-model.trim="filter" type="search" placeholder="Filter" aria-label="Filter" spellcheck="false">
            <span class="dt-chips">
                <button v-for="chip of chips" :key="chip.value" type="button" class="chip" :class="{on: (chip.value === show)}" @click="show = chip.value">
                    {{ chip.label }}
                    <span class="muted">{{ chip.count }}</span>
                </button>
            </span>
        </template>
        <template #empty_act><button type="button" class="primary" @click="click_new_secret"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>New secret</button></template>
        <template #cell="{row, column}">
            <name-cell v-if="(column.key === 'name')" :icon="SECRETS_ICON" :name="row.name" :line="((row.service === null) ? 'library' : (row.env ? 'env' : 'service'))" mono/>
            <span v-else-if="(column.key === 'length')">{{ row.length }} characters</span>
            <span v-else-if="(column.key === 'users')" class="muted"><span class="dt-ph-words">used by </span><span v-for="user of row.users" :key="user" class="value-line">{{ user }}</span></span>
        </template>
        <template #actions="{row, ask}">
            <button type="button" class="danger" :disabled="busy" @click="ask(row.question, 'Delete', () => drop(row))">Delete…</button>
        </template>
    </data-table>
    <under-page :at="['new']" name="New secret">
        <secret-form @cancel="leave" @made="made"/>
    </under-page>
</article>
`,
    components: {'data-table': data_table, 'name-cell': name_cell, 'page-head': page_head, 'secret-form': secret_form, 'under-page': under_page},
    data: function () {
        return {
            SECRETS_ICON: CATEGORIES.find(v => v.key === 'secrets').icon,
            global: [],
            services: [],
            env: [],
            known: false,
            trouble: '',
            filter: '',
            show: 'all',
            busy: false,
            bad: false,
            note: '',
        };
    },
    computed: {
        chips: function () {
            return [
                {value: 'all', label: 'All', count: this.rows.length},
                {value: 'library', label: 'Library', count: this.global.length},
                {value: 'services', label: 'Services', count: this.services.length + this.env.length},
            ];
        },
        // Its name over where it is kept, its length, who has a copy; on a phone the copies a
        // line of their own
        columns: function () {
            return [
                {key: 'name', label: 'Name'},
                {key: 'length', label: 'Length', room: 14, fold: 1, align: 'right', phone: 'hide'},
                {key: 'users', label: 'Used by', room: 30, fold: 2, phone: 'row'},
            ];
        },
        // The footer: how many, in the library and held by services
        foot: function () {
            const all = this.rows.length;
            return [{text: `${all} ${(all === 1) ? 'secret' : 'secrets'}`, tone: ''}, {text: `${this.global.length} in library`, tone: ''}, {text: `${this.services.length + this.env.length} in services`, tone: ''}];
        },
        // The library first, then each service's own, then the variables kept for each
        rows: function () {
            const library = this.global.map(v => library_row(v));
            const own = this.services.map(v => ({name: v.name, service: v.service, length: v.length, users: [v.service], question: `Delete? ${v.service} loses the secret`}));
            const env = this.env.map(v => ({name: v.name, service: v.service, env: true, length: v.length, users: [v.service], question: `Delete? ${v.service} runs without the secret from the next start`}));
            return library.concat(own, env);
        },
        // The rows the chips and the find box leave
        rows_shown: function () {
            const wanted = this.filter.toLowerCase();
            return this.rows.filter(function (row) {
                if (((this.show === 'services') && (row.service === null)) || ((this.show === 'library') && (row.service !== null))) {
                    return false;
                }
                return (wanted === '') || `${row.name} ${row.service || ''}`.toLowerCase().includes(wanted);
            }, this);
        },
    },
    methods: {
        // The library's by its name; a service's own by its name and the service, a variable apart
        // from a secret of the same name
        row_key: function (row) {
            return (row.service === null) ? row.name : `${row.name}@${row.service}${row.env ? ' variable' : ''}`;
        },
        load: async function () {
            this.trouble = '';
            try {
                const loaded = await control_call('/api/v1/secrets', 'GET');
                this.global = loaded.global;
                this.services = loaded.services;
                this.env = loaded.env;
                this.known = true;
            }
            catch (error) {
                this.trouble = `Failed to load secrets: ${error.message}`;
            }
        },
        click_new_secret: function () {
            page_under.open(['new'], 'New secret');
        },
        leave: function () {
            page_under.leave();
        },
        made: function (event) {
            this.keep(event.kept, event.said);
            page_under.leave();
        },
        drop: async function (row) {
            this.busy = true;
            const kept = await secret_write({service: row.service, name: row.name, value: '', env: row.env});
            this.busy = false;
            this.keep(kept, `${row.name} deleted`);
        },
        // What the door answered: what it keeps now, or what it refused in its own words
        keep: function (kept, said) {
            this.bad = (kept.error !== undefined);
            this.note = this.bad ? kept.error : said;
            if (this.bad === false) {
                this.global = kept.global;
                this.services = kept.services;
                this.env = kept.env;
                this.known = true;
                this.trouble = '';
            }
        },
    },
    created: function () {
        this.load();
    },
};

// A secret of the library, with the services that have a copy of it; a token that reads a
// repository on GitHub, with those it is of
function library_row(secret)
{
    const {name, length} = secret;
    if (secret.github === undefined) {
        return {name, service: null, length, users: (secret.given_to.length === 0) ? ['none'] : secret.given_to, question: `Delete ${name}? Services keep their copies`};
    }
    return {name, service: null, length, users: secret.github.map(v => `GitHub: ${v}`), question: `Delete? No more GitHub updates of ${secret.github.join(', ')}`};
}

export default secrets_form;
