import CATEGORIES from './categories.js';
import control_call from './control_call.js';
import data_table from './data_table.js';
import name_cell from './name_cell.js';
import page_head from './page_head.js';
import page_under from './page_under.js';
import plural from './plural.js';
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
    <data-table :columns="columns" :rows="rows_shown" :rows_all="rows" :known="known" :trouble="trouble" :row_key="row_key" :under="[]" :says_of="says_of" :note="note" :note_bad="bad" framed :total="rows.length" :foot="foot" :empty_icon="SECRETS_ICON" empty_title="No secrets yet" empty="A secret is written down once into the library and copied into the services given it; a service's own is made on its page." @again="load">
        <template #tools>
            <input v-model.trim="filter" type="search" placeholder="Find a secret" aria-label="Find a secret by its name or its service" spellcheck="false">
            <span class="dt-chips">
                <button v-for="chip of chips" :key="chip.value" type="button" class="chip" :class="{on: (chip.value === show)}" @click="show = chip.value">
                    {{ chip.label }}
                    <span class="muted">{{ chip.count }}</span>
                </button>
            </span>
        </template>
        <template #empty_act><button type="button" class="primary" @click="click_new_secret"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>New secret</button></template>
        <template #cell="{row, column}">
            <name-cell v-if="(column.key === 'name')" :icon="SECRETS_ICON" :name="row.name" :line="((row.service === null) ? 'the library' : (row.env ? 'a variable of one service' : 'for one service'))" mono/>
            <span v-else-if="(column.key === 'length')">{{ plural(row.length, '# character', '# characters') }}</span>
            <span v-else-if="(column.key === 'users')" class="muted"><span class="dt-ph-words">given to </span>{{ row.users }}</span>
        </template>
        <template #actions="{row, ask}">
            <button type="button" class="danger" :disabled="busy" @click="ask(row.question, 'Forget it', () => drop(row))">Take it away…</button>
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
                {value: 'library', label: 'The library', count: this.global.length},
                {value: 'services', label: 'Held by services', count: this.services.length + this.env.length},
            ];
        },
        // Its name over where it is kept, its length, who has a copy; on a phone the copies a
        // line of their own
        columns: function () {
            return [
                {key: 'name', label: 'Name'},
                {key: 'length', label: 'Length', fold: 1, align: 'right', phone: 'hide'},
                {key: 'users', label: 'Given to', fold: 2, phone: 'row'},
            ];
        },
        // The footer: how many, in the library and held by services
        foot: function () {
            const all = this.rows.length;
            return [{text: `${all} ${(all === 1) ? 'secret' : 'secrets'}`, tone: ''}, {text: `${this.global.length} in the library`, tone: ''}, {text: `${this.services.length + this.env.length} held by services`, tone: ''}];
        },
        // The library first, then each service's own, then the variables kept for each
        rows: function () {
            const library = this.global.map(v => ({name: v.name, service: null, length: v.length, users: v.given_to.join(', ') || 'no service', question: `Forget ${v.name}? Services holding a copy keep theirs.`}));
            const own = this.services.map(v => ({name: v.name, service: v.service, length: v.length, users: v.service, question: `Forget it? ${v.service} will not find it any more.`}));
            const env = this.env.map(v => ({name: v.name, service: v.service, env: true, length: v.length, users: v.service, question: `Forget it? ${v.service} runs without it from its next start.`}));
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
        plural,
        // The line under its name on its page: where it is kept, and who has it
        says_of: function (row) {
            if (row.service === null) {
                return {text: 'In the library, to give to any app: each gets a copy of its own.', tone: ''};
            }
            return {text: row.env ? `A variable of ${row.service}, kept out of the config.` : `Kept for ${row.service} alone.`, tone: ''};
        },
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
                this.trouble = `The secrets could not be read: ${error.message}`;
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
            this.keep(kept, `${row.name} is gone`);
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

export default secrets_form;
