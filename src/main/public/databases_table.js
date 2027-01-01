import CATEGORIES from './categories.js';
import data_table from './data_table.js';
import database_cell from './database_cell.js';

// The databases in the kit's table card, on Databases and on a remote's Databases tab: the find
// box and the state chips narrow it, a click on a row opens the database (open). The page gives
// the rows, as database_rows.js makes them; known is false until they are read, and trouble why
// they could not be (again: Retry); remote is false where they are all on one. The slots
// head_acts and empty_act are data-table's.
const databases_table = {
    template: `
<data-table :columns="columns" :rows="rows_shown" row_key="key" :row_class="(row => (row.bad ? 'dt-bad' : []))" :on_row="(row => $emit('open', row))" :known="known" :trouble="trouble" framed :title="title" :total="rows.length" :foot="foot" :empty_icon="DATABASES_ICON" :empty_title="empty_title" @again="$emit('again')">
    <template #head_acts><slot name="head_acts"/></template>
    <template #tools>
        <input v-model.trim="filter" type="search" placeholder="Filter" aria-label="Filter" spellcheck="false">
        <span class="dt-chips">
            <button v-for="chip of chips" :key="chip.value" type="button" class="chip" :class="{on: (chip.value === show)}" @click="show = chip.value">
                <span v-if="(chip.dot !== null)" class="dot" :class="chip.dot"/>
                {{ chip.label }}
                <span class="muted">{{ chip.count }}</span>
            </button>
        </span>
    </template>
    <template #empty_act><slot name="empty_act"/></template>
    <template #cell="{row, column}"><database-cell :row="row" :column="column" @select="$emit('select', $event)"/></template>
</data-table>
`,
    components: {'data-table': data_table, 'database-cell': database_cell},
    props: {
        rows: {type: Array, required: true},
        known: {type: Boolean, default: true},
        trouble: {type: String, default: ''},
        title: {type: String, default: ''},
        machine: {type: Boolean, default: true},
        empty_title: {type: String, required: true},
    },
    emits: ['again', 'open', 'select'],
    data: function () {
        return {DATABASES_ICON: CATEGORIES.find(v => v.key === 'databases').icon, filter: '', show: 'all'};
    },
    computed: {
        rows_shown: function () {
            const words = this.filter.toLowerCase().split(/\s+/).filter(v => v !== '');
            const show = this.show;
            return this.rows.filter(function (row) {
                if ((show === 'running') && (row.dot !== 'running')) {
                    return false;
                }
                if ((show === 'needs') && (row.bad === false)) {
                    return false;
                }
                const text = [row.name, row.server, row.engine, row.machine].concat(row.apps).join(' ').toLowerCase();
                return words.every(v => text.includes(v));
            });
        },
        chips: function () {
            const rows = this.rows;
            return [
                {value: 'all', label: 'All', dot: null, count: rows.length},
                {value: 'running', label: 'Running', dot: 'running', count: rows.filter(v => v.dot === 'running').length},
                {value: 'needs', label: 'Issues', dot: 'failed', count: rows.filter(v => v.bad).length},
            ];
        },
        // The name over what is wrong or what it is, its engine, remote, size, the apps it is
        // given to, its state; on a phone the engine and the remote share a line, the apps one
        // of their own
        columns: function () {
            const columns = [
                {key: 'name', label: 'Name'},
                {key: 'engine', label: 'Engine', room: 13, fold: 4},
                {key: 'machine', label: 'Remote', room: 14, fold: 3},
                {key: 'size', label: 'Size', room: 9, align: 'right', fold: 2, phone: 'hide'},
                {key: 'apps', label: 'Used by', room: 26, wraps: true, fold: 5, phone: 'row'},
                {key: 'state', label: 'Status', room: 22, phone: 'state'},
            ];
            return this.machine ? columns : columns.filter(v => (v.key !== 'machine'));
        },
        // The footer: how many, how many run, how many need a look
        foot: function () {
            const running = this.rows.filter(v => v.dot === 'running').length;
            const bad = this.rows.filter(v => v.bad).length;
            const out = [{text: `${this.rows.length} ${(this.rows.length === 1) ? 'database' : 'databases'}`, tone: ''}, {text: `${running} running`, tone: ''}];
            if (bad > 0) {
                out.push({text: `${bad} ${(bad === 1) ? 'issue' : 'issues'}`, tone: 'bad'});
            }
            return out;
        },
    },
};

export default databases_table;
