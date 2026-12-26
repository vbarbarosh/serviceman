import control_call from './control_call.js';
import database_rows from './database_rows.js';
import databases_table from './databases_table.js';

// A machine's Databases tab: the databases on it, in the table the Databases page has, and
// + New database here. A click on a row opens the database's page on Databases.
const remote_databases = {
    template: `
<article id="detail" class="list">
    <!-- The kit's table card, as Services on a machine: its title and count, New database here
         at its right end; with none yet, what would be here and how to bring the first up -->
    <databases-table :rows="rows" :known="(answer !== null)" :trouble="trouble" :title="('Databases on ' + (view.title || view.name))" :machine="false" empty_title="No database here yet" empty="New database here brings up a database server on this machine, empty or with a sample, given to your apps by its URL." @again="load" @open="$emit('databases', {page: 'database', server: $event.server, database: $event.database})" @select="$emit('select', $event)">
        <template #head_acts><button type="button" class="link dt-head-act" :disabled="(view.phase !== 'online')" :title="((view.phase === 'online') ? 'A database whose data stays on this machine' : 'Once it is online')" @click="$emit('databases', {page: 'new', remote: view.name})"><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>New database here</button></template>
        <template #empty_act><button type="button" class="primary" :disabled="(view.phase !== 'online')" @click="$emit('databases', {page: 'new', remote: view.name})"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>New database here</button></template>
    </databases-table>
</article>
`,
    components: {'databases-table': databases_table},
    props: ['view'],
    emits: ['databases', 'select'],
    data: function () {
        return {answer: null, trouble: ''};
    },
    computed: {
        rows: function () {
            if (this.answer === null) {
                return [];
            }
            return database_rows(this.answer.servers.filter(v => v.remote === this.view.name), this.answer.engines);
        },
    },
    methods: {
        load: async function () {
            this.trouble = '';
            try {
                this.answer = await control_call('/api/v1/databases', 'GET');
            }
            catch (error) {
                this.trouble = `Its databases could not be read: ${error.message}`;
            }
        },
    },
    created: function () {
        this.load();
    },
};

export default remote_databases;
