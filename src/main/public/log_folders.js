import data_table from './data_table.js';
import log_folder_form from './log_folder_form.js';
import log_folder_service_of from './log_folder_service_of.js';
import log_folders_write from './log_folders_write.js';
import logline_link from './logline_link.js';
import name_cell from './name_cell.js';
import page_under from './page_under.js';
import state_pill from './state_pill.js';
import under_page from './under_page.js';

const COLUMNS = [
    {key: 'path', label: 'Folder'},
    {key: 'service_now', label: 'Service', fold: 1},
    {key: 'state', label: 'Status', phone: 'state'},
];
const FOLDER_ICON = '<path d="M3 6.5A1.5 1.5 0 0 1 4.5 5H9l2 2h8.5A1.5 1.5 0 0 1 21 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5z"/>';

// The folders a machine's agent reads besides its containers, while its logs are sent: a row
// each, with the service its lines are about and whether it can be read. A click on a row goes to
// the folder's own page, where it is changed; Add a folder is a page too, both under the machine's
// Logs tab, /remotes/<name>/logs/folders.
//
//     view   the machine, as the status has it
const log_folders = {
    template: `
<div class="log-folders">
    <data-table :columns="COLUMNS" :rows="rows" :total="rows.length" row_key="path" :under="['folders']" :says_of="(row => ({text: (row.why || ('read a line at a time, as ' + row.service_now)), tone: ((row.why === '') ? '' : 'bad')}))" :note="note" :note_bad="(note !== '')" :row_class="(row => ((row.state.tone === 'bad') ? 'dt-bad' : ''))" framed title="Folders" :foot="foot" empty="None. Every file in a folder here is read besides its containers, a line at a time, from the moment it is added.">
        <template #head_acts><button type="button" class="link dt-head-act" @click="click_add_a_folder"><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>Add a folder</button></template>
        <template #cell="{row, column}">
            <name-cell v-if="(column.key === 'path')" :icon="FOLDER_ICON" :name="row.path" :line="row.why" tone="bad" mono/>
            <code v-else-if="(column.key === 'service_now')">{{ row.service_now }}</code>
            <state-pill v-else :tone="row.state.tone" :text="row.state.text"/>
        </template>
        <template #actions="{row, ask}">
            <button type="button" class="danger" :disabled="busy" @click="ask('Stop reading ' + row.path + '? The files stay as they are, and so do their lines in Logline.', 'Stop reading it', () => drop(row))">Stop reading it…</button>
        </template>
        <template #details="{row}">
            <div v-if="(row.link !== null)">
                <dt>Its lines</dt>
                <dd><a :href="row.link" target="_blank" rel="noopener">in Logline ↗</a></dd>
            </div>
        </template>
        <template #page="{row}">
            <log-folder-form :key="row.path" :remote="view.name" :dirs="view.logline.dirs" :folder="row" @cancel="leave" @saved="saved"/>
        </template>
    </data-table>
    <under-page :at="['folders', 'new']" name="Add a folder">
        <log-folder-form :remote="view.name" :dirs="view.logline.dirs" @cancel="leave" @saved="leave"/>
    </under-page>
</div>
`,
    components: {'data-table': data_table, 'log-folder-form': log_folder_form, 'name-cell': name_cell, 'state-pill': state_pill, 'under-page': under_page},
    props: {
        view: {type: Object, required: true},
    },
    data: function () {
        return {busy: false, note: '', COLUMNS, FOLDER_ICON};
    },
    computed: {
        rows: function () {
            return this.view.logline.dirs.map(function (item) {
                const service_now = item.service || log_folder_service_of(item.path);
                const state = state_of(this.view, item.path);
                return {path: item.path, service: item.service, service_now, state, why: state.why, link: logline_link(this.view.logline, 'service', service_now, [this.view.name])};
            }, this);
        },
        // How many folders, and how many files in them the machine reads now
        foot: function () {
            if (this.rows.length === 0) {
                return null;
            }
            const out = [{text: `${this.rows.length} ${(this.rows.length === 1) ? 'folder' : 'folders'}`, tone: ''}];
            const status = this.view.logline.status;
            if ((status !== null) && status.collecting && (status.files !== undefined)) {
                out.push({text: `${status.files} ${(status.files === 1) ? 'file' : 'files'} read`, tone: ''});
            }
            return out;
        },
    },
    methods: {
        click_add_a_folder: function () {
            page_under.open(['folders', 'new'], 'Add a folder');
        },
        leave: function () {
            page_under.leave();
        },
        // One changed on its own page, which goes on under the path it has now
        saved: function (path) {
            page_under.rename(path);
        },
        drop: async function (row) {
            this.busy = true;
            this.note = '';
            const problem = await log_folders_write(this.view.name, this.view.logline.dirs.filter(v => (v.path !== row.path)));
            this.busy = false;
            this.note = problem || '';
        },
    },
};

// How a folder stands, as its machine last said: {tone, text, why}
function state_of(view, path)
{
    if (view.logline.logs === 'off') {
        return {tone: 'idle', text: 'off', why: ''};
    }
    if (view.phase !== 'online') {
        return {tone: 'idle', text: 'offline', why: ''};
    }
    const status = view.logline.status;
    if ((status === null) || (status.collecting === false)) {
        return {tone: 'idle', text: 'not read yet', why: ''};
    }
    const why = (status.dir_errors === undefined) ? undefined : status.dir_errors[path];
    return (why === undefined) ? {tone: 'run', text: 'reading', why: ''} : {tone: 'bad', text: 'cannot be read', why};
}

export default log_folders;
