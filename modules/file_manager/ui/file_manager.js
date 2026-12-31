import copy_progress from './copy_progress.js';
import data_table from '../../data_table.js';
import data_transfer_read from './data_transfer_read.js';
import dot_files from '../../dot_files.js';
import folder_field from '../../folder_field.js';
import markdown_view from './markdown_view.js';
import place_said from './place_said.js';
import rename_said from './rename_said.js';
import storage_get from '../../storage_get.js';
import storage_set from '../../storage_set.js';
import there_in from './there_in.js';
import there_said from './there_said.js';
import upload_queue from './upload_queue.js';

// How often the copies between disks are asked about while one is under way
const TRANSFERS_POLL_MS = 1000;

// A copy none of whose bytes moved for this long says so: its speed is of the last three seconds
const STILL_SHOWN_MS = 3000;

// What a file takes of a disk is whole blocks, and nearly every one has them this big
const BLOCK_BYTES = 4096;

// Files landing in the folder shown read it again at most this often: a thousand small files
// are a thousand landings
const REREAD_MS = 1000;

// A drop counted quicker than this shows no Counting card: it would only flash
const COUNTING_SHOWN_MS = 300;

// The failed files Uploads keeps in view, the latest
const COPY_FAILED_ROWS = 3;

// The copies between machines in line that have a row before all of them are asked for
const COPIES_SHOWN = 6;

// The files a copy would write over that have a row before all of them are asked for
const THERE_SHOWN = 4;

// The folders copied into lately, kept in this browser for the next copy: how many, and where
const LATELY_KEPT = 5;
const LATELY_KEY = 'serviceman.file_manager.lately';

const THERE_COLUMNS = [
    {key: 'path', label: 'Name', wraps: true},
    {key: 'there', label: 'There now', phone: 'row'},
    {key: 'from', label: 'The copy', phone: 'row'},
];

// Names in the order a person counts them, a2 before a10
const NAMES = new Intl.Collator(undefined, {numeric: true});

// The longest a size and a date are in the list: 1023MB, 364d ago
const WIDEST_BYTES = 1023*1024*1024;
const WIDEST_AGE_MS = 364*86400*1000;

// A file larger than this is opened in a tab, not read into the page
const EDIT_MAX_BYTES = 10*1024*1024;

// A Markdown file larger than this is shown as its text alone: drawn whole it would hold the page
const RENDERED_MAX_BYTES = 1024*1024;

// Whether a Markdown file opens as it reads, or as its text: as the last one was looked at here
const RENDERED_KEY = 'serviceman.file_manager.rendered';

// What a disk says of a rename or a move onto a name that is taken, which it never replaces
const RE_TAKEN = / is there already$/;

// Names that are not text whatever their size: opened in a tab, never read into the editor
const RE_NOT_TEXT = /\.(png|jpe?g|gif|webp|avif|ico|bmp|tiff?|pdf|zip|gz|tgz|bz2|xz|zst|7z|rar|tar|jar|war|deb|rpm|iso|img|dmg|exe|dll|so|o|a|class|pyc|wasm|mp3|mp4|m4a|webm|mkv|mov|avi|ogg|oga|flac|wav|woff2?|ttf|otf|eot|sqlite3?|db)$/i;

// The languages the editor offers, as the picker shows them
const LANGUAGES = [
    {value: 'text', label: 'plain text'},
    {value: 'css', label: 'CSS'},
    {value: 'diff', label: 'diff'},
    {value: 'dockerfile', label: 'Dockerfile'},
    {value: 'go', label: 'Go'},
    {value: 'html', label: 'HTML'},
    {value: 'javascript', label: 'JavaScript'},
    {value: 'json', label: 'JSON'},
    {value: 'jsx', label: 'JSX'},
    {value: 'lua', label: 'Lua'},
    {value: 'markdown', label: 'Markdown'},
    {value: 'nginx', label: 'nginx'},
    {value: 'perl', label: 'Perl'},
    {value: 'php', label: 'PHP'},
    {value: 'properties', label: 'ini / properties'},
    {value: 'python', label: 'Python'},
    {value: 'ruby', label: 'Ruby'},
    {value: 'rust', label: 'Rust'},
    {value: 'shell', label: 'shell'},
    {value: 'sql', label: 'SQL'},
    {value: 'toml', label: 'TOML'},
    {value: 'tsx', label: 'TSX'},
    {value: 'typescript', label: 'TypeScript'},
    {value: 'xml', label: 'XML'},
    {value: 'yaml', label: 'YAML'},
];

// The language a file is written in, by its name
const LANGUAGE_BY_EXTENSION = {
    bash: 'shell', cjs: 'javascript', conf: 'properties', css: 'css', diff: 'diff', env: 'shell',
    go: 'go', htm: 'html', html: 'html', ini: 'properties', js: 'javascript', json: 'json',
    jsx: 'jsx', lua: 'lua', markdown: 'markdown', md: 'markdown', mjs: 'javascript', patch: 'diff',
    php: 'php', pl: 'perl', properties: 'properties', py: 'python', rb: 'ruby', rs: 'rust',
    scss: 'css', service: 'properties', sh: 'shell', sql: 'sql', svg: 'xml', toml: 'toml',
    ts: 'typescript', tsx: 'tsx', vue: 'html', xml: 'xml', yaml: 'yaml', yml: 'yaml', zsh: 'shell',
};

// A file dropped beside the list never opens in the tab and loses the page. An editor takes
// its own drops, and a drag of text is left to the field under it.
addEventListener('dragover', function (event) {
    if ((event.defaultPrevented === false) && is_files_drag(event)) {
        event.preventDefault();
        event.dataTransfer.dropEffect = 'none';
    }
});
addEventListener('drop', function (event) {
    if (is_files_drag(event)) {
        event.preventDefault();
    }
});

// One folder at a time, read from the API under `base` when asked and kept nowhere, and
// files from here copied into the open folder. The host page gives the API, the colours
// (--bg, --panel, --fg, --muted, --line, --hover, --accent) and its usual classes; its one
// table, data-table, is imported from the page beside it.
const file_manager = {
    template: `
<article class="fm" @dragover="drag_over" @dragleave="drag_leave" @drop="dropped">
    <!-- Where this is: every folder on the way is a step back to it -->
    <div class="fm-path">
        <button type="button" class="fm-icon" title="Up one folder" aria-label="Up one folder" :disabled="(busy || offline || parent === null)" @click="go(parent)">
            <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 19V5M5 12l7-7 7 7"/></svg>
        </button>
        <button type="button" class="fm-icon" :title="(home_title || 'The folder it starts in')" aria-label="Home folder" :disabled="(busy || offline)" @click="go('')">
            <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 11l8-7 8 7v9a1 1 0 0 1-1 1h-5v-6h-4v6H5a1 1 0 0 1-1-1z"/></svg>
        </button>
        <input v-if="editing" ref="path_field" v-model.trim="typed" class="fm-typed" spellcheck="false" @keyup.enter="typed_open" @keyup.esc="editing = false" @blur="edit_end">
        <nav v-else ref="crumbs" class="fm-crumbs" title="Click a folder to go back to it, or the empty space to type a path" @click.self="edit_start">
            <template v-for="(crumb, i) of crumbs" :key="crumb.path">
                <span v-if="(i > 1)" class="muted">/</span>
                <button type="button" class="fm-crumb" :class="{on: (i === crumbs.length - 1 && open_file === null)}" :disabled="(busy || offline)" @click="go(crumb.path)">{{ crumb.label }}</button>
            </template>
            <template v-if="(open_file !== null)">
                <span v-if="(crumbs.length > 1)" class="muted">/</span>
                <span class="fm-crumb on">{{ open_file.name }}</span>
            </template>
        </nav>
        <button type="button" class="fm-icon" title="Type a path" aria-label="Type a path" :disabled="offline" @click="edit_start">
            <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 20h4L19.5 8.5a2.1 2.1 0 0 0-3-3L5 17z"/></svg>
        </button>
        <button type="button" class="fm-icon" :title="(open_file === null ? 'Refresh this folder' : 'Refresh this file')" aria-label="Refresh" :disabled="(busy || offline || path === null)" @click="refresh">
            <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2"><path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3"/><path d="M19.5 2.5v4.2h-4.2"/></svg>
        </button>
    </div>
    <template v-if="(open_file === null)">
    <!-- The bar and the note under it are one head, kept in view over the list while something
         is ticked or asked -->
    <div class="fm-head">
        <!-- One bar, always in the same place: what can be done with nothing ticked, with
             something ticked, and the one question an action asks before it happens -->
        <div class="list-tools fm-bar" :class="{picked: (chosen_names.length > 0 || mode !== '' || there_ask !== null)}">
            <!-- Before anything else: what a copy or an upload would write over -->
            <template v-if="(there_ask !== null)">
                <span><b>{{ there_ask.title }}</b> — {{ there_words.text }}</span>
                <span class="fm-there-acts">
                    <button v-if="(there_words.rest !== '')" type="button" class="primary" @click="there_answer('keep')">{{ there_words.rest }}</button>
                    <button v-if="(there_words.over !== '')" type="button" class="danger" @click="there_answer('over')">{{ there_words.over }}</button>
                    <button type="button" @click="there_answer('')">Don't copy</button>
                </span>
            </template>
            <template v-else-if="(mode === 'folder')">
                <span>New folder in <code>{{ here }}</code></span>
                <input ref="ask" v-model.trim="folder_name" placeholder="its name — foo/bar goes deep" spellcheck="false" @keyup.enter="folder_make" @keyup.esc="mode = ''">
                <button type="button" class="primary" :disabled="(acting || offline || folder_name === '')" @click="folder_make">Create</button>
                <button type="button" @click="mode = ''">Cancel</button>
            </template>
            <template v-else-if="(mode === 'rename')">
                <span>Rename <code>{{ chosen_names[0] }}</code> to</span>
                <input ref="ask" v-model.trim="new_name" spellcheck="false" @keyup.enter="rename" @keyup.esc="mode = ''">
                <button type="button" class="primary" :disabled="(acting || offline || new_name === '' || new_name === chosen_names[0] || ask_refusal !== '')" @click="rename">Rename</button>
                <button type="button" @click="mode = ''">Cancel</button>
            </template>
            <template v-else-if="(mode === 'move')">
                <span>Move {{ chosen_text }} to</span>
                <folder-field ref="ask" v-model="move_to" :base="base" beside none_says="make it first, with New folder" placeholder="the folder to move to" aria-label="The folder to move to" @found="ask_found = $event" @enter="move" @escape="mode = ''"/>
                <button type="button" class="primary" :disabled="(acting || offline || move_to === '' || move_to === path || ask_refusal !== '')" @click="move">Move</button>
                <button type="button" @click="mode = ''">Cancel</button>
            </template>
            <template v-else-if="(mode === 'copy')">
                <span>Copy {{ chosen_text }} to</span>
                <select v-model="copy_disk" aria-label="The machine to copy to" @pointerdown="disk_pressed = true" @keydown="disk_pressed = false" @change="disk_picked">
                    <option v-for="item of targets" :key="item.value" :value="item.value">{{ item.label }}</option>
                </select>
                <folder-field ref="ask" v-model="copy_dir" :base="copy_target.base" :where="copy_target.title" beside none_says="the copy makes it" :lately="copy_lately" placeholder="the folder there" aria-label="The folder there" @found="ask_found = $event" @lately="lately_take" @enter="copy_start" @escape="mode = ''"/>
                <button type="button" class="primary" :disabled="(acting || copy_disk === '' || copy_dir === '' || copy_here || ask_refusal !== '')" :title="(copy_here ? 'Already in that folder: pick another machine or another folder' : '')" @click="copy_start">Copy</button>
                <button type="button" @click="mode = ''">Cancel</button>
            </template>
            <template v-else-if="(mode === 'delete')">
                <span class="bad">Delete {{ chosen_text }}{{ (title ? ' from ' + title : '') }}? {{ delete_says }}</span>
                <button type="button" class="danger" :disabled="(acting || offline)" @click="remove">Delete</button>
                <button type="button" @click="mode = ''">Cancel</button>
            </template>
            <template v-else-if="(chosen_names.length > 0)">
                <b>{{ chosen_text }}</b>
                <button v-for="act of chosen_acts" :key="act.act" type="button" class="primary" :disabled="(offline || (act.refusal !== undefined))" :title="((act.refusal === undefined) ? act.title : act.refusal)" @click="click_act(act, chosen_file)">{{ act.label }}</button>
                <a class="button" :href="download_url" download>Download</a>
                <button v-if="(chosen_names.length === 1)" type="button" :disabled="offline" @click="mode_open('rename')">Rename</button>
                <button type="button" :disabled="offline" @click="mode_open('move')">Move to…</button>
                <button v-if="copy_able" type="button" :disabled="offline" title="Copy to another folder, on this machine or another" @click="mode_open('copy')">Copy to…</button>
                <button type="button" class="danger" :disabled="offline" @click="mode_open('delete')">Delete…</button>
                <span class="list-right"><button type="button" class="fm-icon" title="Untick them all" aria-label="Untick them all" @click="chosen = {}"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></span>
            </template>
            <template v-else>
                <input v-model.trim="filter" type="search" class="find-box" placeholder="Find in this folder" aria-label="Find in this folder" spellcheck="false">
                <button type="button" class="chip" :class="{on: show_dot_files}" :aria-pressed="(show_dot_files ? 'true' : 'false')" :title="(show_dot_files ? 'Hide the names that start with a dot' : 'Show the names that start with a dot')" @click="click_dot_files"><span class="chip-check" aria-hidden="true"></span>Dot files <span class="muted">{{ dot_count }}</span></button>
                <span class="list-right">
                    <button type="button" class="add" :disabled="(offline || path === null)" @click="mode_open('folder')"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>New folder</button>
                    <button type="button" :disabled="(offline || path === null)" title="A whole folder, its inner folders too; or drop it on the list" @click="$refs.folder_picker.click()">Upload folder</button>
                    <button type="button" class="primary" :disabled="(offline || path === null)" title="Or drop them on the list, or paste them with Ctrl+V" @click="$refs.picker.click()">Upload files</button>
                </span>
            </template>
        </div>
        <!-- What the page knows the disk will refuse is said under the question, before it is asked -->
        <p v-if="(ask_refusal !== '')" class="bad fm-note">{{ ask_refusal }}</p>
        <p v-else-if="(note_shown !== '')" :class="(note_bad ? 'bad' : 'muted')" class="fm-note"><span v-if="note_busy" class="spin"/>{{ note_shown }}</p>
        <!-- The files it is asked about, each as it is there and as the copy brings it -->
        <data-table v-if="((there_ask !== null) && (there_ask.names.length > 0))" :key="there_ask.id" class="fm-there" framed :columns="THERE_COLUMNS" :rows="there_ask.names" row_key="path" :limit="THERE_SHOWN" :foot="there_foot">
            <template #cell="{row, column}">
                <template v-if="(column.key === 'path')">{{ row.path }}</template>
                <template v-else><span class="fm-there-label">{{ column.label }}</span><span :title="there_moment(row, column.key)">{{ there_file(row, column.key) }}</span><b v-if="((column.key === 'there') && (row.standing === 'newer'))" class="fm-newer">newer</b></template>
            </template>
        </data-table>
    </div>
    <!-- A copy asked for deep in a long folder has its panel far above: a line stays where the
         person is, says how the copies stand and leads to the panel -->
    <p v-if="(copies_away && (transfers_here.length > 0))" class="fm-said"><b>{{ transfer_copy.title }}</b> <span class="muted">{{ transfer_summary }}</span> <button type="button" class="link" @click="top_show">{{ ((transfers_here.length > 1) ? 'Show them' : 'Show it') }}</button></p>
    <input ref="picker" type="file" multiple hidden @change="picked">
    <input ref="folder_picker" type="file" webkitdirectory hidden @change="picked">
    <!-- What is on its way there, one file at a time, above the folder it lands in -->
    <!-- A drop being read: what it holds so far. Nothing goes before it is counted. -->
    <!-- Shaped as Uploads will be, so nothing under it moves when the copy takes its place; a
         drop counted in a moment never shows it -->
    <copy-progress v-if="((counting !== null) && counting.shown)" :copy="counting_copy">
        <template #acts><button type="button" @click="counting.stop = true">Cancel</button></template>
    </copy-progress>
    <!-- Not room enough on that disk for all of it: what fits, or nothing -->
    <div v-if="(room_ask !== null)" class="card fm-uploads fm-room">
        <div class="list-head">
            <b>Uploads</b>
            <span class="muted fm-copy-summary">{{ room_ask.files }} {{ plural(room_ask.files, 'file', 'files') }} · {{ format_bytes(room_ask.bytes) }}</span>
        </div>
        <p class="fm-room-what">{{ room_ask.text }}</p>
        <div class="fm-room-acts">
            <button v-if="(room_ask.fit_files > 0)" type="button" class="primary" @click="room_answer(true)">Copy what fits: {{ room_ask.fit_files }} {{ plural(room_ask.fit_files, 'file', 'files') }}, {{ format_bytes(room_ask.fit_bytes) }}</button>
            <button type="button" @click="room_answer(false)">Don't copy</button>
        </div>
    </div>
    <copy-progress v-if="(queue.copies.length > 0)" :copy="upload_copy">
        <template #acts>
            <button v-if="(queue.copying && (queue.paused === false))" type="button" @click="queue.pause()">Pause</button>
            <button v-if="queue.paused" type="button" class="primary" @click="queue.resume()">Resume</button>
            <button v-if="queue.copying" type="button" @click="queue.stop()">Cancel</button>
            <button v-else type="button" class="fm-icon" title="Take it off the page: the files stay in the folder" aria-label="Close" @click="queue.clear()"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>
        </template>
        <!-- What failed stays in view, the last few of it, until its × takes the card off -->
        <div v-for="item of copy_failed" :key="item.label" class="fm-copy">
            <code :title="item.label">{{ item.label }}</code>
            <span class="fm-copy-state bad" :title="item.said">{{ item.said }}</span>
        </div>
    </copy-progress>
    <!-- Copies that do not fit where they go, those ticked together as one: what fits of them, or
         nothing. They wait for the answer in line, with the page closed too. -->
    <div v-for="ask of copy_asks" :key="ask.id" class="card fm-uploads fm-room">
        <div class="list-head">
            <b>{{ ask.title }}</b>
            <span class="muted fm-copy-summary">{{ ask.summary }}</span>
        </div>
        <p class="fm-room-what">{{ ask.text }}</p>
        <div class="fm-room-acts">
            <button v-if="ask.fits" type="button" class="primary" :disabled="acting" @click="copy_fit(ask)">Copy all of it</button>
            <button v-else-if="(ask.fit_files > 0)" type="button" class="primary" :disabled="acting" @click="copy_fit(ask)">Copy what fits: {{ ask.fit_files.toLocaleString('en-US') }} {{ plural(ask.fit_files, 'file', 'files') }}, {{ format_bytes(ask.fit_bytes) }}</button>
            <button type="button" :disabled="acting" @click="copy_refuse(ask)">Don't copy</button>
        </div>
    </div>
    <!-- Copies between this disk and another, run by the server: they go on with the page closed.
         All of them are one copy, as Uploads is: one count, Pause, the file on its way -->
    <copy-progress v-if="(transfers_here.length > 0)" ref="copies" :copy="transfer_copy">
        <template #acts>
            <button v-if="(transfer_going && (transfers_paused === false))" type="button" @click="transfers_pause">Pause</button>
            <button v-if="(transfer_going && transfers_paused)" type="button" class="primary" @click="transfers_resume">Resume</button>
            <button v-if="transfer_going" type="button" @click="transfers_cancel">{{ ((transfers_here.filter(transfer_going_of).length > 1) ? 'Cancel all' : 'Cancel') }}</button>
            <button v-else type="button" class="fm-icon" title="Take it off the page: what was copied stays where it went" aria-label="Close" @click="transfers_clear"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>
        </template>
        <!-- Each copy in line, in the order they go: two folders asked for one after the other
             read as two, and one of them can be taken off the line -->
        <ul v-if="(transfer_rows.length > 0)" class="fm-line">
            <li v-for="row of transfer_rows" :key="row.item.id" :title="row.title">
                <svg v-if="(row.item.kind === 'dir')" class="dt-icon fm-dir" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M3 7a1 1 0 0 1 1-1h5l2 2h9a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z"/></svg>
                <svg v-else-if="(row.item.kind !== null)" class="dt-icon fm-file" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M13 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V9z"/><path d="M13 3v6h6"/></svg>
                <span v-else/>
                <span class="fm-line-name"><b>{{ row.item.name }}</b> <span v-if="(row.where !== '')" class="muted">{{ row.where }}</span></span>
                <span class="fm-line-state" :class="row.tone"><span v-if="(row.share !== null)" class="meter"><i :style="{width: (Math.max(2, Math.round(row.share*100)) + '%')}"/></span><span v-if="row.busy" class="spin"/>{{ row.said }}</span>
                <span class="fm-line-size muted">{{ row.size }}</span>
                <button v-if="transfer_going_of(row.item)" type="button" class="fm-icon" :title="((row.item.phase === 'waiting') ? 'Take it off the line' : 'Stop this copy: the others go on')" :aria-label="('Cancel ' + row.item.name)" @click="transfer_cancel(row.item)"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>
                <span v-else/>
            </li>
        </ul>
        <button v-if="((transfer_rows.length > 0) && (transfers_here.length > COPIES_SHOWN))" type="button" class="link fm-line-all" @click="transfers_whole = (transfers_whole === false)">{{ (transfers_whole ? 'Show fewer' : ('Show all ' + transfers_here.length)) }}</button>
        <!-- What failed or was left out stays in view, the last few of it, until its × takes the card off -->
        <div v-for="item of transfer_failed" :key="item.id" class="fm-copy">
            <code :title="item.title">{{ item.name }}</code>
            <span class="fm-copy-state bad" :title="item.title">{{ item.said }}</span>
        </div>
    </copy-progress>
    <!-- The whole row is the control: a folder opens, a file takes the tick -->
    <data-table v-if="(path !== null)" ref="list" :key="path" class="fm-table dt-banded" :columns="columns" :rows="items_shown" :rows_widest="rows_widest" row_key="name" :empty="empty_text" :sort="{key: sort, down: sort_desc}" :selected="chosen_names" :chosen="row_chosen" :on_row="row_click" @sort="sort_by" @selected="chosen_set">
        <template #cell="{row, column}">
            <template v-if="(column.key === 'name')">
                <svg v-if="(row.kind === 'dir')" class="dt-icon fm-dir" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 7a1 1 0 0 1 1-1h5l2 2h9a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z"/></svg>
                <svg v-else class="dt-icon fm-file" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2"><path d="M13 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V9z"/><path d="M13 3v6h6"/></svg>
                <b v-if="(row.kind === 'dir')">{{ row.name }}</b>
                <a v-else :href="file_url(row)" target="_blank" rel="noreferrer" :title="(is_editable(row) ? ('Open it here — Ctrl-click opens it ' + opens_said) : ('Open it ' + opens_said))" @click.stop="name_click(row, $event)">{{ row.name }}</a>
            </template>
            <template v-else-if="(column.key === 'size')">{{ (row.kind === 'dir' ? '—' : (row.size === null ? '' : format_bytes(row.size))) }}</template>
            <span v-else class="muted" :title="mtime_title(row)">{{ (row.mtime_ms === null ? '' : format_ms_ago(now - row.mtime_ms)) }}</span>
        </template>
    </data-table>
    <p v-if="(path !== null)" class="muted fm-foot">{{ summary }} · drop files or folders here, or paste them with Ctrl+V, to copy them in</p>
    </template>
    <!-- One file of the folder, read into an editor in place of the list -->
    <template v-else>
        <!-- Its bar and the note under it, one head as the list's -->
        <div class="fm-head">
            <div class="list-tools fm-bar picked" :class="{'fm-bar-rendered': is_rendered}">
                <template v-if="(edit_ask === 'conflict')">
                    <span class="bad">{{ open_file.name }} changed on the disk since it was opened here.</span>
                    <button type="button" class="danger" :disabled="saving" @click="save(true)">Overwrite it</button>
                    <button type="button" @click="discard('reload')">Load theirs</button>
                    <button type="button" @click="edit_ask = ''">Cancel</button>
                </template>
                <template v-else-if="(edit_ask !== '')">
                    <span class="bad">{{ ask_text }}</span>
                    <button type="button" class="primary" :disabled="saving" @click="save_then_go">Save</button>
                    <button type="button" class="danger" @click="discard(edit_ask)">Discard changes</button>
                    <button type="button" @click="edit_ask = ''">Keep editing</button>
                </template>
                <template v-else>
                    <b>{{ open_file.name }}</b>
                    <span class="muted">{{ file_meta }}</span>
                    <!-- A Markdown file as it reads, or its text to be edited -->
                    <span v-if="can_render" class="seg">
                        <button type="button" :class="{on: is_rendered}" :aria-pressed="(is_rendered ? 'true' : 'false')" title="As it reads" @click="click_rendered">Rendered</button>
                        <button type="button" :class="{on: (is_rendered === false)}" :aria-pressed="(is_rendered ? 'false' : 'true')" title="Its text, to be edited" @click="click_markdown">Markdown</button>
                    </span>
                    <span v-if="dirty" class="fm-dirty">● not saved</span>
                    <span class="list-right">
                        <select v-model="language" aria-label="Language" :disabled="(open_file.state !== 'ready')">
                            <option v-for="item of LANGUAGES" :key="item.value" :value="item.value">{{ item.label }}</option>
                        </select>
                        <button type="button" class="chip" :class="{on: wrap}" :aria-pressed="(wrap ? 'true' : 'false')" title="Wrap long lines" @click="wrap = !wrap"><span class="chip-check" aria-hidden="true"></span>wrap</button>
                        <a class="button" :href="file_url(open_file)" target="_blank" rel="noreferrer">Open {{ opens_said }}</a>
                        <button type="button" class="primary" :disabled="(dirty === false || saving || offline)" title="Ctrl+S" @click="save(false)"><span v-if="saving" class="spin"/>{{ saving ? 'saving…' : 'Save' }}</button>
                        <button type="button" @click="file_close">Close</button>
                    </span>
                </template>
            </div>
            <p v-if="(edit_note !== '')" :class="(edit_bad ? 'bad' : 'muted')" class="fm-note"><span v-if="saving" class="spin"/>{{ edit_note }}</p>
        </div>
        <div v-if="(open_file.state === 'loading')" class="card fm-editor-msg muted"><span class="spin"/>reading {{ open_file.name }}…</div>
        <div v-else-if="(open_file.state === 'binary')" class="card fm-editor-msg">
            <p><b>{{ open_file.name }}</b> is not text, so it is not opened here.</p>
            <p v-if="(open_acts.length > 0)" class="fm-acts"><button v-for="act of open_acts" :key="act.act" type="button" class="primary" :disabled="(offline || (act.refusal !== undefined))" :title="((act.refusal === undefined) ? act.title : act.refusal)" @click="click_act(act, open_file)">{{ act.label }}</button></p>
            <p><a :href="file_url(open_file)" target="_blank" rel="noreferrer">Open it {{ opens_said }}</a> · <a :href="download_one(open_file)" download>Download it</a></p>
        </div>
        <div v-else-if="(open_file.state === 'error')" class="card fm-editor-msg bad">{{ open_file.error }}</div>
        <markdown-view v-if="((open_file.state === 'ready') && is_rendered)" :text="rendered_text" :path="open_file.path" :file_url="path_url" :picture_url="picture_url" @open="link_open"/>
        <div v-show="((open_file.state === 'ready') && (is_rendered === false))" ref="editor" class="card fm-editor"></div>
    </template>
    <!-- Files and folders dropped anywhere on the file manager are copied into the folder shown.
         Fixed over the part of it in view, wherever the page is scrolled. -->
    <div v-if="dragging" class="fm-drop" :style="drop_style"><span>Drop files or folders to copy into <code>{{ here }}</code><template v-if="user">, written as {{ user }}</template></span></div>
</article>
`,
    // base       where the API is: GET base?path=, base/file/<path>, base/tar, POST base/upload…
    // open_base  where a file opens in a tab of its own, its path appended; base/file by default
    // opens_in   where that is, in the host's words, `in a tab` by default: a desktop app hands the
    //            file to another program, and says so
    // title      the name of the place, for the question before a delete
    // deletes_to where a deleted name goes, in the host's words, for that question too: a desktop
    //            app says `the trash of this computer`. None by default: nothing brings it back
    // user       who the files are written as, for the hint on a drop
    // home_title what the home button says it goes to
    // start      the folder opened first, or a file to show in its folder; the disk's starting
    //            folder when none. Another one named later is gone to.
    // transfers  where the host's copies between disks are; none, and no file is copied away
    // disk       this disk's name among them
    // targets    the disks a file may be copied to: [{value, label, title, base, online}], title
    //            its plain name, base where its folders are read, as this disk's are
    // acts       what the host does with a file of a kind, beside Download: [{act, label, title,
    //            names, head, refusal}]. A file whose name `names` matches (a RegExp), or whose
    //            first bytes are `head`, read when it is ticked alone, has a button `label`;
    //            `refusal`, when there is one, keeps it greyed, saying why. None by default.
    components: {'copy-progress': copy_progress, 'data-table': data_table, 'folder-field': folder_field, 'markdown-view': markdown_view},
    props: ['base', 'theme', 'offline', 'open_base', 'opens_in', 'title', 'deletes_to', 'user', 'home_title', 'start', 'transfers', 'disk', 'targets', 'acts'],
    // path       the folder now shown, each time another one is, for the host to keep: in the
    //            address, say, where a reload finds it and gives it back as `start`. With true
    //            when it is where `start` led, and no step of its own.
    // act        one of `acts` clicked, {act, path, name, size, mtime_ms}: the file's
    emits: ['path', 'act'],
    data: function () {
        return {
            LANGUAGES,
            THERE_COLUMNS,
            THERE_SHOWN,
            // The file read into the editor, while there is one: {name, path, size, mtime_ms,
            // state: loading | ready | binary | error, error}
            open_file: null,
            // The text as it was read or last saved, to tell an edit from a revert
            original_text: '',
            // The open file is shown as it reads, and the text it is drawn from, edits in it
            is_rendered: false,
            rendered_text: '',
            dirty: false,
            saving: false,
            // The question the editor bar is asking: close, leave, reload or conflict
            edit_ask: '',
            // Where a leave was going, for when the question is answered
            leave_to: [],
            language: 'text',
            wrap: false,
            edit_note: '',
            edit_bad: false,
            path: null,
            // The place being looked for (open_nearest), null when none is; and how many were so
            // far: what is read for one before the last is nobody's
            named: null,
            place: 0,
            typed: '',
            items: [],
            now: Date.now(),
            note: '',
            bad: false,
            busy: false,
            // A file led to by its path has a dot before its name: the list it is in shows it,
            // whatever the choice is
            dot_file_led: false,
            // Narrows the open folder by name; walking into another folder keeps it
            filter: '',
            sort: 'name',
            sort_desc: false,
            // The one question the bar is asking, if any: folder, rename, move, copy or delete
            mode: '',
            // The path bar as a field to type into, instead of the folders on the way
            editing: false,
            // What is ticked, by name; walking into another folder unticks everything
            chosen: {},
            new_name: '',
            move_to: '',
            folder_name: '',
            act_note: '',
            act_bad: false,
            act_busy: false,
            // The copies' panel was out of view, far above, when the last copy was asked for, and
            // has not been seen since
            copies_away: false,
            acting: false,
            // The files chosen for this disk, and what became of each. The page keeps them,
            // not this tab: a copy goes on while another tab is open, and is here on coming back.
            queue: upload_queue(this.base),
            dragging: false,
            // Where the drop zone stands on the screen while something is dragged over
            drop_style: {},
            // A drop being read: {files, bytes, stop}; null when none is
            counting: null,
            // Not room enough on the disk for a drop: what it needs, what fits; null when all fits
            room_ask: null,
            // The questions about files that are there already, the first one in the bar: {id,
            // title, resolve} and what there_said puts in words
            there_asks: [],
            // The last file that was under way, shown while none is
            copy_last: null,
            // What Uploads said when it was paused, held as it was until Resume
            frozen: null,
            // Shown, not kept aside: only a tab in view takes a paste
            active: true,
            // The copies between disks the host is running, as it last said
            transfer_items: [],
            // The host's copies are paused: none goes until Resume
            transfers_paused: false,
            // Every copy in line has its row, however many they are
            transfers_whole: false,
            COPIES_SHOWN,
            copy_disk: '',
            copy_dir: '',
            // The machine to copy to was picked with a press, not with the keys
            disk_pressed: false,
            // What is at the folder a move or a copy is to go into, as its field found it; null
            // while none is asked for
            ask_found: null,
            // The folders copied into lately, the newest first: [{disk, dir}]
            lately: [],
            // The first bytes of the files read for `acts`, by file_key_of: as text, a byte a
            // character
            heads: {},
        };
    },
    computed: {
        // A folder is open and its machine is there: what is dropped or pasted has a place
        can_take: function () {
            return (this.path !== null) && (this.offline === false);
        },
        // The question in the bar, null while there is none, and its words
        there_ask: function () {
            return (this.there_asks.length === 0) ? null : this.there_asks[0];
        },
        there_words: function () {
            return (this.there_ask === null) ? null : there_said(this.there_ask);
        },
        // Of thousands the first are named, and the table says so
        there_foot: function () {
            const shown = this.there_ask.names.length;
            return (this.there_ask.there > shown) ? [{text: `the first ${shown} of ${this.there_ask.there.toLocaleString('en-US')}`, tone: ''}] : null;
        },
        // The very folder the names stand in, as the question opens: there is nothing to bring there
        copy_here: function () {
            return (this.copy_disk === this.disk) && (this.copy_dir.replace(/(.)\/+$/, '$1') === this.path);
        },
        // The machine a copy goes to; one forgotten since the question opened is not there
        copy_target: function () {
            return this.targets.find(v => v.value === this.copy_disk) || {title: this.copy_disk, base: '', online: false};
        },
        // The folders copied into lately, offered before any is written: those on machines still
        // there, and not the very folder shown
        copy_lately: function () {
            const out = [];
            for (const item of this.lately) {
                const target = this.targets.find(v => v.value === item.disk);
                if ((target !== undefined) && ((item.disk !== this.disk) || (item.dir !== this.path))) {
                    out.push({key: `${item.disk}:${item.dir}`, path: item.dir, label: target.label, disk: item.disk});
                }
            }
            return out;
        },
        // What is to be known of the folder a move or a copy goes into, null for nothing
        ask_place: function () {
            if ((this.ask_found === null) || ((this.mode !== 'move') && (this.mode !== 'copy'))) {
                return null;
            }
            return place_said(this.ask_found, (this.mode === 'copy') ? this.copy_target : null);
        },
        copy_able: function () {
            return Boolean(this.transfers) && Array.isArray(this.targets) && (this.targets.length > 0);
        },
        // One taken off the line before it began has nothing to show, and one that asks has a card
        // of its own (copy_asks)
        transfers_here: function () {
            return this.transfer_items.filter(v => ((v.from.disk === this.disk) || (v.to.disk === this.disk)) && ((v.phase !== 'cancelled') || (v.ms > 0)) && (v.phase !== 'asks'));
        },
        // The copies that wait for an answer since they do not fit, those asked for together as one
        copy_asks: function () {
            const batches = new Map();
            for (const item of this.transfer_items.filter(v => (v.phase === 'asks') && ((v.from.disk === this.disk) || (v.to.disk === this.disk)))) {
                batches.set(item.batch, (batches.get(item.batch) || []).concat([item]));
            }
            return Array.from(batches.values(), this.copy_ask);
        },
        transfer_going: function () {
            return this.transfers_here.some(transfer_going_of);
        },
        // Every copy of this disk at once, as Uploads counts its files: the files and bytes in,
        // and how long the copies have run and what they carried in that time, for their rate.
        // A copy not weighed yet (a folder still walked) is counted once it is, and one stopped
        // while others went on counts for what it carried: the rest of it is not coming.
        transfer_total: function () {
            const out = {files: 0, files_done: 0, failed: 0, room: 0, bytes: 0, bytes_done: 0, unweighed: 0, ms: 0, bytes_since: 0, ratio: 0};
            const stopped = this.transfers_here.every(v => (v.phase === 'cancelled'));
            for (const item of this.transfers_here) {
                const dir = (item.kind === 'dir');
                if (item.size === null) {
                    if (item.phase === 'error') {
                        out.files++;
                        out.failed++;
                    }
                    else if (transfer_going_of(item)) {
                        out.unweighed++;
                    }
                    continue;
                }
                const done = dir ? item.files_done : ((item.phase === 'ok') ? 1 : 0);
                const cut = (item.phase === 'cancelled') && (stopped === false);
                const files = cut ? done : (dir ? item.files : 1);
                out.files += files;
                out.files_done += done;
                out.room += item.left.room || 0;
                out.bytes += cut ? item.received : item.size;
                out.bytes_done += (item.phase === 'ok') ? item.size : item.received;
                // What a folder left out, and what a copy that failed did not carry
                if ((item.phase === 'ok') || (item.phase === 'error')) {
                    out.failed += files - done;
                }
                if (item.ms > 0) {
                    out.ms += item.ms;
                    out.bytes_since += ((item.phase === 'ok') ? item.size : item.received) - ((item.began_at === null) ? 0 : item.began_at);
                }
            }
            out.ratio = (out.bytes === 0) ? ((out.files === 0) ? 0 : out.files_done/out.files) : Math.min(1, out.bytes_done/out.bytes);
            return out;
        },
        // "48% · 1417 of 2940 files · 1.4GB of 2.9GB", as Uploads says it
        transfer_summary: function () {
            const total = this.transfer_total;
            if ((total.files === 0) && (total.unweighed > 0)) {
                return 'counting what to copy…';
            }
            const said = [`${total.files_done} of ${total.files} ${plural(total.files, 'file', 'files')}`, `${format_bytes(total.bytes_done)} of ${format_bytes(total.bytes)}`];
            if (total.files > 1) {
                said.unshift(`${Math.floor(total.ratio*100)}%`);
            }
            if (total.unweighed > 0) {
                said.push(`${total.unweighed} more ${plural(total.unweighed, 'copy', 'copies')} counted…`);
            }
            if (total.failed > 0) {
                said.push(`${total.failed} failed`);
            }
            if (total.room > 0) {
                said.push(`${total.room.toLocaleString('en-US')} did not fit`);
            }
            return said.join(' · ');
        },
        // From the rate the copies have carried at, their pauses aside; null while it is too
        // early to tell, while a copy in line is not counted yet, and while no byte moves
        transfer_left_ms: function () {
            const total = this.transfer_total;
            const now = this.transfer_now;
            if ((this.transfer_going === false) || (total.unweighed > 0) || (total.ms <= 2000) || (total.bytes_since <= 0) || now.busy || (now.unit !== undefined)) {
                return null;
            }
            return Math.max(0, total.bytes - total.bytes_done)*total.ms/total.bytes_since;
        },
        // How the bytes of the copy shown go to the other machine, and why not straight. A copy
        // within one machine goes nowhere, and says nothing of it.
        transfer_facts: function () {
            const item = this.transfer_shown;
            if ((item === null) || (item.from.disk === item.to.disk)) {
                return [];
            }
            if (item.way === 'straight') {
                return [{name: 'Route', said: 'straight, machine to machine'}];
            }
            if (item.way === 'serviceman') {
                return [{name: 'Route', said: (item.way_why === '') ? 'through serviceman' : `through serviceman: ${item.way_why}`}];
            }
            return [{name: 'Route', said: '…'}];
        },
        // The speed across every copy, each copy's own graph laid where its bytes fall among all
        transfer_samples: function () {
            const total = this.transfer_total.bytes;
            const out = [];
            let offset = 0;
            for (const item of this.transfers_here) {
                if (item.size === null) {
                    continue;
                }
                if ((total > 0) && Array.isArray(item.samples)) {
                    for (const point of item.samples) {
                        out.push({x: Math.min(1, (offset + point.x*item.size)/total), y: point.y});
                    }
                }
                offset += item.size;
            }
            return out;
        },
        // The copy the file line is of: the one under way, else the last that carried anything
        // (one that failed before its first byte is a row below), else the first in line
        transfer_shown: function () {
            const going = this.transfers_here.find(v => ['copying', 'retrying', 'paused'].includes(v.phase));
            if (going !== undefined) {
                return going;
            }
            const ended = this.transfers_here.filter(v => ['ok', 'error', 'cancelled'].includes(v.phase) && (v.size !== null));
            if (ended.length > 0) {
                return ended.at(-1);
            }
            const waiting = this.transfers_here.find(v => v.phase === 'waiting');
            return (waiting === undefined) ? null : waiting;
        },
        // The rows of the copies in line, each by its name, how it stands and how much it is, none
        // for one copy alone: the panel says it. A long line shows what counts until all of it is
        // asked for: what failed last, the copy under way and the ones after it, then what is over
        transfer_rows: function () {
            const items = this.transfers_here;
            if (items.length < 2) {
                return [];
            }
            const failed = items.filter(v => (v.phase === 'error')).slice(-COPY_FAILED_ROWS);
            const over = items.filter(v => ['ok', 'cancelled'].includes(v.phase)).reverse();
            const first = failed.concat(items.filter(transfer_going_of), over).slice(0, COPIES_SHOWN);
            return (this.transfers_whole ? items : items.filter(v => first.includes(v))).map(this.transfer_row);
        },
        // Where the copies go, or come from, in a few words each: said once when it is one place
        transfer_places: function () {
            return new Set(this.transfers_here.map(this.transfer_where));
        },
        // Every copy of this disk as one copy, for the panel Uploads has
        transfer_copy: function () {
            const total = this.transfer_total;
            const count = this.transfers_here.length;
            const where = (this.transfer_places.size === 1) ? ` ${this.transfer_where(this.transfers_here[0])}` : '';
            let state = 'going';
            if (this.transfer_going === false) {
                state = (total.files_done + total.failed === total.files) ? 'done' : 'stopped';
            }
            else if (this.transfers_paused) {
                state = 'paused';
            }
            return {
                title: (count === 1) ? `Copy ${this.transfers_here[0].name}${where}` : `${count} copies${where}`,
                state,
                summary: this.transfer_summary,
                counting: ((total.files === 0) && (total.unweighed > 0)),
                files: total.files,
                files_done: total.files_done,
                failed: total.failed,
                over: this.transfer_over,
                bytes: total.bytes,
                bytes_done: total.bytes_done,
                samples: this.transfer_samples,
                left_ms: this.transfer_left_ms,
                now: this.transfer_now,
                facts: this.transfer_facts,
            };
        },
        // The file line: what is on its way, and while nothing is, why
        transfer_now: function () {
            const item = this.transfer_shown;
            if (item === null) {
                return null;
            }
            const now = ((item.now === null) || (item.now === undefined)) ? {label: item.name, size: item.size, done: item.received} : item.now;
            const out = {label: now.label, size: now.size, done: now.done, unit: now.unit, going: ['copying', 'paused'].includes(item.phase), said: '', bad: false, busy: false};
            if (item.phase === 'waiting') {
                out.said = this.transfers_paused ? 'not started yet' : 'waits for a copy between other machines';
            }
            else if ((item.size === null) && transfer_going_of(item)) {
                out.said = (item.kind === 'dir') ? 'reading the folder…' : 'weighing the file…';
                out.busy = true;
            }
            else if (item.phase === 'retrying') {
                out.said = `${item.said} — trying again in ${item.wait_s}s`;
                out.bad = true;
            }
            else if ((item.phase === 'copying') && (item.still_ms >= STILL_SHOWN_MS)) {
                out.said = `waiting for ${this.target_label(item.waits_for)} · ${Math.floor(item.still_ms/1000)}s`;
                out.busy = true;
            }
            return out;
        },
        // What failed, the latest few, as Uploads lists its files that failed: a copy that
        // failed, where it has no row of its own, each name a folder left out, and what else it
        // left out (links, sockets, the names past those kept). The rest are counted in the line
        // above.
        transfer_failed: function () {
            const rows = [];
            for (const item of this.transfers_here) {
                if (item.phase === 'error') {
                    if (this.transfer_rows.length === 0) {
                        rows.push({id: item.id, name: item.name, said: item.said, title: this.transfer_way(item)});
                    }
                    continue;
                }
                if ((item.phase !== 'ok') || (item.said === '')) {
                    continue;
                }
                const left = item.left;
                for (const name of left.names) {
                    rows.push({id: `${item.id}/${name.path}`, name: `${item.name}/${name.path}`, said: name.said, title: `${item.name}/${name.path}\n${name.said}`});
                }
                if ((left.unread + (left.room || 0) > left.names.length) || (left.links > 0) || (left.others > 0)) {
                    rows.push({id: item.id, name: item.name, said: item.said, title: this.transfer_done_title(item)});
                }
            }
            return rows.slice(-COPY_FAILED_ROWS);
        },
        // What the copies came to, for the one line they are once they are over: "2 files copied to
        // vps2", 3.1MB. null while one of them is on its way, and where a line cannot say it: some
        // failed or were stopped, left something out, or went to several places
        transfer_over: function () {
            const items = this.transfers_here;
            const places = new Set(items.map(v => this.transfer_where(v)));
            if ((places.size !== 1) || items.some(v => ((v.phase !== 'ok') || (v.said !== '')))) {
                return null;
            }
            const total = this.transfer_total;
            const is_files = items.every(v => (v.kind === 'file'));
            const kind = is_files ? 'files' : (items.every(v => (v.kind === 'dir')) ? 'folders' : 'items');
            const what = (items.length === 1) ? items[0].name : `${items.length} ${kind}`;
            return {
                title: `${what} copied ${Array.from(places)[0]}`,
                summary: is_files ? format_bytes(total.bytes) : `${total.files.toLocaleString('en-US')} ${plural(total.files, 'file', 'files')} · ${format_bytes(total.bytes)}`,
            };
        },
        open_root: function () {
            return this.open_base ? this.open_base : `${this.base}/file`;
        },
        opens_said: function () {
            return this.opens_in ? this.opens_in : 'in a tab';
        },
        parent: function () {
            if ((this.path === null) || (this.path === '/')) {
                return null;
            }
            const at = this.path.lastIndexOf('/');
            return (at === 0) ? '/' : this.path.slice(0, at);
        },
        // Whether the open file can be shown as it reads: a Markdown one, and no book
        can_render: function () {
            const file = this.open_file;
            return ['loading', 'ready'].includes(file.state) && (language_of(file.name) === 'markdown') && (file.size <= RENDERED_MAX_BYTES);
        },
        // What the editor bar says about the open file, beside its name
        file_meta: function () {
            const file = this.open_file;
            const said = [format_bytes(file.size)];
            if (file.mtime_ms !== null) {
                said.push(`modified ${format_ms_ago(Date.now() - file.mtime_ms)}`);
            }
            return said.join(' · ');
        },
        ask_text: function () {
            const name = this.open_file.name;
            if (this.edit_ask === 'reload') {
                return `Read ${name} again, and lose what was changed here?`;
            }
            return `${name} has changes that are not saved.`;
        },
        // Every folder on the way from the root to here, each one a place to go back to
        crumbs: function () {
            if (this.path === null) {
                return [];
            }
            const out = [{label: '/', path: '/'}];
            let at = '';
            for (const part of this.path.split('/')) {
                if (part === '') {
                    continue;
                }
                at = `${at}/${part}`;
                out.push({label: part, path: at});
            }
            return out;
        },
        here: function () {
            return (this.crumbs.length === 0) ? '' : this.crumbs[this.crumbs.length - 1].label;
        },
        columns: function () {
            return [{key: 'name', label: 'Name', sort: true, wraps: true}, {key: 'size', label: 'Size', sort: true, fold: 2, align: 'right'}, {key: 'mtime', label: 'Modified', sort: true, fold: 1}];
        },
        show_dot_files: function () {
            return dot_files.shown || this.dot_file_led;
        },
        dot_count: function () {
            return this.items.filter(v => v.name.startsWith('.')).length;
        },
        // Folders first whatever the order, then by the column picked
        items_shown: function () {
            const wanted = this.filter.toLowerCase();
            const out = this.items.filter(v => (this.show_dot_files || (v.name.startsWith('.') === false)) && ((wanted === '') || v.name.toLowerCase().includes(wanted)));
            const sign = this.sort_desc ? -1 : 1;
            const sort = this.sort;
            out.sort(function (a, b) {
                if ((a.kind === 'dir') !== (b.kind === 'dir')) {
                    return (a.kind === 'dir') ? -1 : 1;
                }
                if ((sort === 'size') && (a.size !== b.size)) {
                    return sign*((a.size || 0) - (b.size || 0));
                }
                if ((sort === 'mtime') && (a.mtime_ms !== b.mtime_ms)) {
                    return sign*((a.mtime_ms || 0) - (b.mtime_ms || 0));
                }
                // Equal sizes and dates fall back to the name, always A to Z
                return ((sort === 'name') ? sign : 1)*NAMES.compare(a.name, b.name);
            });
            return out;
        },
        // The longest name of a folder and of a file, with a size and a date as long as any: the
        // table keeps its columns by them while it draws only the rows in view
        rows_widest: function () {
            const out = [];
            for (const kind of ['dir', 'file']) {
                const items = this.items_shown.filter(v => (v.kind === kind));
                if (items.length > 0) {
                    const name = items.reduce((longest, v) => ((v.name.length > longest.length) ? v.name : longest), '');
                    out.push({name, kind, size: WIDEST_BYTES, mtime_ms: this.now - WIDEST_AGE_MS});
                }
            }
            return out;
        },
        chosen_text: function () {
            const count = this.chosen_names.length;
            return (count === 1) ? this.chosen_names[0] : `${count} items`;
        },
        // What Delete takes along: a folder goes with all it holds. And where to, when the host says
        delete_says: function () {
            const dirs = this.items.filter(v => (v.kind === 'dir') && this.chosen_names.includes(v.name));
            if (this.deletes_to) {
                if (this.chosen_names.length === 1) {
                    return (dirs.length === 1) ? `It goes with everything in it, to ${this.deletes_to}.` : `It goes to ${this.deletes_to}.`;
                }
                return (dirs.length === 0) ? `They go to ${this.deletes_to}.` : `A folder goes with everything in it, to ${this.deletes_to}.`;
            }
            if (this.chosen_names.length === 1) {
                return (dirs.length === 1) ? 'It goes with everything in it, and nothing brings it back.' : 'Nothing brings it back.';
            }
            return (dirs.length === 0) ? 'Nothing brings them back.' : 'A folder goes with everything in it, and nothing brings them back.';
        },
        // The one file ticked, {name, path, size, mtime_ms}; null for a folder or several names
        chosen_file: function () {
            const item = (this.chosen_names.length === 1) ? this.items.find(v => v.name === this.chosen_names[0]) : undefined;
            return ((item === undefined) || (item.kind !== 'file')) ? null : Object.assign({path: `${this.path}/${item.name}`}, item);
        },
        // The host's acts on the one file ticked, by its name or its first bytes
        chosen_acts: function () {
            return (this.chosen_file === null) ? [] : this.acts_of(this.chosen_file);
        },
        // And on the file opened that is no text
        open_acts: function () {
            return ((this.open_file === null) || (this.open_file.state !== 'binary')) ? [] : this.acts_of(this.open_file);
        },
        // Why the question the bar asks would be refused, as far as this page knows, in the
        // disk's own words; '' when it knows no reason. A rename onto a name the folder shown
        // holds: a disk never replaces one. The list may be old, and a move goes to a folder
        // that is not shown, so the disk is asked all the same and has the last word.
        ask_refusal: function () {
            if ((this.mode === 'rename') && (this.new_name !== this.chosen_names[0]) && this.items.some(v => v.name === this.new_name)) {
                return `${this.new_name} is there already. A rename replaces nothing: type another name, or delete that one first.`;
            }
            return ((this.ask_place !== null) && this.ask_place.stops) ? this.ask_place.text : '';
        },
        empty_text: function () {
            if (this.items.length === 0) {
                return 'An empty folder.';
            }
            if (this.filter !== '') {
                return 'Nothing in this folder matches the filter.';
            }
            return 'Only dot files here — the dot files chip shows them.';
        },
        // What the folder holds, under the list: what is shown, and what is not
        summary: function () {
            const dirs = this.items_shown.filter(v => v.kind === 'dir').length;
            const files = this.items_shown.length - dirs;
            let bytes = 0;
            for (const item of this.items_shown) {
                bytes += ((item.kind === 'dir') || (item.size === null)) ? 0 : item.size;
            }
            const said = [`${dirs} ${plural(dirs, 'folder', 'folders')}`, `${files} ${plural(files, 'file', 'files')}`, format_bytes(bytes)];
            const hidden = this.items.length - this.items_shown.length;
            if (hidden > 0) {
                said.push(`${hidden} not shown`);
            }
            return said.join(' · ');
        },
        // The bar says what went wrong, or what an action did; reading a folder says nothing
        // when it works, since the list is the answer
        // What was done, then what is wrong, then what is to be known of the place asked for
        note_shown: function () {
            if (this.act_note !== '') {
                return this.act_note;
            }
            if (this.bad) {
                return this.note;
            }
            return (this.ask_place === null) ? '' : this.ask_place.text;
        },
        note_bad: function () {
            return (this.act_note !== '') ? this.act_bad : this.bad;
        },
        // An action's note while the machine still works on it turns a ring
        note_busy: function () {
            return (this.act_note !== '') && this.act_busy;
        },
        // Every upload at once: files and bytes in, and what the copying under way has done since
        // it began, for its rate. Bytes that were in before (a file carried on) are not its work.
        copy_total: function () {
            const out = {files: 0, files_done: 0, failed: 0, bytes: 0, bytes_done: 0, files_since: 0, bytes_since: 0, ratio: 0};
            for (const item of this.queue.copies) {
                out.files++;
                out.bytes += item.size;
                if (item.phase === 'ok') {
                    out.files_done++;
                    out.bytes_done += item.size;
                }
                else if ((item.phase === 'copying') || (item.phase === 'retrying') || (item.phase === 'sent')) {
                    out.bytes_done += item.sent;
                }
                else if (item.phase === 'error') {
                    out.failed++;
                }
                if ((item.began >= this.queue.began) && (item.began > 0)) {
                    out.files_since += (item.phase === 'ok') ? 1 : 0;
                    out.bytes_since += ((item.phase === 'ok') ? item.size : item.sent) - (((item.began_at === null) || (item.began_at === undefined)) ? 0 : item.began_at);
                }
            }
            out.ratio = (out.bytes === 0) ? ((out.files === 0) ? 0 : out.files_done/out.files) : out.bytes_done/out.bytes;
            return out;
        },
        // "48% · 1417 of 2940 files · 1.4GB of 2.9GB"; the speed and the time left are under the
        // graph. One file has no graph: its own row says it all.
        copy_summary: function () {
            const total = this.copy_total;
            if (this.queue.making !== null) {
                return `making ${this.queue.making.total} ${plural(this.queue.making.total, 'folder', 'folders')}: ${this.queue.making.done} made`;
            }
            const said = [`${total.files_done} of ${total.files} ${plural(total.files, 'file', 'files')}`, `${format_bytes(total.bytes_done)} of ${format_bytes(total.bytes)}`];
            if (total.files > 1) {
                said.unshift(`${Math.floor(total.ratio*100)}%`);
            }
            if (total.failed > 0) {
                said.push(`${total.failed} failed`);
            }
            if (this.queue.bad && (this.queue.copying === false)) {
                said.push(this.queue.note);
            }
            return said.join(' · ');
        },
        // The longer of two guesses, from the whole copy's rate: by bytes, and by files, since a
        // thousand small files are a thousand answers to wait for, whatever their bytes; null
        // while it is too early to tell
        copy_left_ms: function () {
            const total = this.copy_total;
            const ms = Date.now() - this.queue.began - this.queue.paused_ms;
            if ((this.queue.copying === false) || (ms < 2000) || (total.bytes_since === 0)) {
                return null;
            }
            const by_bytes = (total.bytes - total.bytes_done)*ms/total.bytes_since;
            const by_files = (total.files_since > 0) ? (total.files - total.files_done - total.failed)*ms/total.files_since : 0;
            return Math.max(by_bytes, by_files);
        },
        // The file under way: in a stream, the one whose bytes are going now
        copy_now: function () {
            const going = this.queue.copies.filter(v => (v.phase === 'copying') || (v.phase === 'retrying'));
            const item = going.find(v => (v.sent > 0) && (v.sent < v.size));
            return (item !== undefined) ? item : ((going.length > 0) ? going[0] : null);
        },
        // The file under way, or the last one while none is: what the line under the graph shows
        copy_shown: function () {
            if (this.queue.copies.length === 0) {
                return null;
            }
            if (this.copy_now !== null) {
                return this.copy_now;
            }
            return (this.copy_last !== null) ? this.copy_last : this.queue.copies[0];
        },
        // Uploads as one copy, for the panel every copy has. Paused, it stands still as it was:
        // its figures, its graph, its file line.
        upload_copy: function () {
            if (this.frozen !== null) {
                return this.frozen;
            }
            const total = this.copy_total;
            const shown = this.copy_shown;
            let state = 'going';
            if (this.queue.copying === false) {
                state = (total.files_done + total.failed === total.files) ? 'done' : 'stopped';
            }
            return {
                title: 'Uploads',
                state,
                summary: this.copy_summary,
                files: total.files,
                files_done: total.files_done,
                failed: total.failed,
                over: this.upload_over,
                bytes: total.bytes,
                bytes_done: total.bytes_done,
                samples: this.queue.samples,
                left_ms: this.copy_left_ms,
                now: (shown === null) ? null : {label: shown.label, done: shown.sent, size: shown.size, going: (shown.phase === 'copying'), said: (shown.phase === 'retrying') ? this.copy_retry(shown) : '', bad: (shown.phase === 'retrying')},
            };
        },
        // The same of the uploads: "12 files uploaded", 34MB
        upload_over: function () {
            const copies = this.queue.copies;
            if (copies.some(v => (v.phase !== 'ok'))) {
                return null;
            }
            const what = (copies.length === 1) ? copies[0].label : `${copies.length.toLocaleString('en-US')} files`;
            return {title: `${what} uploaded`, summary: format_bytes(this.copy_total.bytes)};
        },
        // A drop being read: what it holds so far, in the panel Uploads will take over, so
        // nothing under it moves when the copy takes its place
        counting_copy: function () {
            return {title: 'Uploads', state: 'counting', files: null, files_done: this.counting.files, failed: 0, bytes: null, bytes_done: this.counting.bytes, samples: [], left_ms: null, now: null};
        },
        // The failed files, the latest few: the rest are counted in the line above
        copy_failed: function () {
            return this.queue.copies.filter(v => v.phase === 'error').slice(-COPY_FAILED_ROWS);
        },
        // Ticks on names the dot-files toggle has hidden do not count
        chosen_names: function () {
            return this.items_shown.filter(v => this.chosen[v.name] === true).map(v => v.name);
        },
        // One chosen file comes as itself; a folder, or several names, come as one tar. The
        // saving stays on this origin: the download attribute holds there and nowhere else.
        download_url: function () {
            const names = this.chosen_names;
            if (names.length === 1) {
                const item = this.items.find(v => v.name === names[0]);
                if ((item !== undefined) && (item.kind === 'file')) {
                    return `${this.base}/file${url_path(`${this.path}/${names[0]}`)}`;
                }
            }
            return `${this.base}/tar?dir=${encodeURIComponent(this.path)}${names.map(v => `&names=${encodeURIComponent(v)}`).join('')}`;
        },
    },
    watch: {
        // Another place named from outside, by a link while this list was kept aside or by the
        // browser's Back. What the list opens itself comes back here too, and is open already.
        start: function (start) {
            if (start && (start !== this.path)) {
                this.go(start, true);
            }
        },
        // A folder that failed while the machine was away is read again once it is back
        offline: function (value) {
            if ((value === false) && this.bad && (this.open_file === null)) {
                this.open((this.path === null) ? (this.start ? this.start : '') : this.path);
            }
        },
        theme: function () {
            this.editor_look();
        },
        language: function () {
            this.editor_language();
        },
        wrap: function () {
            this.editor_wrap();
        },
        // A file landed in the folder shown: the list reads it again, quietly. One landed deeper,
        // in a folder of its own, changes nothing this list shows: its folder was made first.
        copy_now: function (value) {
            if (value !== null) {
                this.copy_last = value;
            }
        },
        // A pause takes back what was in flight; the screen does not show that, it stands still
        'queue.paused': function (value) {
            if (value) {
                const copy = this.upload_copy;
                this.frozen = Object.assign({}, copy, {state: 'paused', now: (copy.now === null) ? null : Object.assign({}, copy.now, {going: true, said: '', bad: false})});
            }
            else {
                this.frozen = null;
            }
        },
        'queue.landed': function () {
            if ((this.path !== null) && this.queue.landed_dirs.includes(this.path)) {
                this.reread_soon();
            }
        },
        // One chosen name is the one a rename starts from; nothing chosen asks nothing about it.
        // A list read again says the same name anew, and what is typed over it stays.
        chosen_names: function (value, old) {
            if ((value.length === 1) && ((old.length !== 1) || (old[0] !== value[0]))) {
                this.new_name = value[0];
            }
            if (this.chosen_file !== null) {
                this.head_read(this.chosen_file);
            }
            if ((value.length === 0) && (this.mode !== 'folder')) {
                this.mode = '';
            }
        },
    },
    methods: {
        plural,
        format_bytes,
        format_ms_ago,
        transfer_going_of,
        open: async function (where) {
            if (this.busy) {
                return;
            }
            const place = this.place;
            const before = this.path;
            this.busy = true;
            this.report('reading…', false);
            this.act_report('', false);
            try {
                const answer = await fetch(`${this.base}?path=${encodeURIComponent(where)}`, {cache: 'no-store'});
                const outcome = await answer.json();
                if (place !== this.place) {
                    return;
                }
                if (answer.ok === false) {
                    this.report(outcome.error, true);
                    return;
                }
                this.path = outcome.path;
                this.typed = outcome.path;
                this.items = outcome.items;
                this.$emit('path', outcome.path, (this.named === (this.start || '')));
                this.crumbs_end();
                this.now = Date.now();
                this.chosen = {};
                this.report(`${outcome.items.length} ${plural(outcome.items.length, 'entry', 'entries')}`, false);
                // Another folder starts at its top, wherever the one before it was scrolled to;
                // the same one read again, after a change in it, stays where it was
                if ((before !== null) && (outcome.path !== before)) {
                    this.$nextTick(this.top_show);
                }
            }
            catch {
                if (place === this.place) {
                    this.report('the answer never came back', true);
                }
            }
            finally {
                if (place === this.place) {
                    this.busy = false;
                }
            }
        },
        // A place looked for, by an address, a link or a path typed. A file is there to be found:
        // its folder opens with the file ticked. A folder deleted since, or not this user's to open,
        // opens the nearest one on its way, for a page that only says so has nowhere to go; the
        // list of that one tells the two apart. It goes over a read under way: the browser's Back
        // may be pressed twice in a row.
        // With `read`, a file that opens here is opened, as a link to it in another file asks.
        open_nearest: async function (where, read) {
            const place = ++this.place;
            let at = where;
            this.named = where;
            this.busy = false;
            await this.open(at);
            while (this.bad && (place === this.place) && at.includes('/') && (at !== '/')) {
                at = at.slice(0, at.lastIndexOf('/')) || '/';
                await this.open(at);
            }
            if (place !== this.place) {
                return;
            }
            this.named = null;
            if (this.bad || (at === where)) {
                return;
            }
            const above = (at === '/') ? '/' : `${at}/`;
            const name = where.slice(above.length).split('/')[0];
            const item = this.items.find(v => v.name === name);
            if ((item !== undefined) && (item.kind === 'file') && (where === `${above}${name}`)) {
                await (((read === true) && this.is_editable(item)) ? this.file_open(item) : this.file_show(name));
            }
            else if ((item !== undefined) && (item.kind === 'dir')) {
                this.act_report(`${above}${name} may not be opened${this.user ? ` as ${this.user}` : ''}: the folder it is in is shown`, true);
            }
            else {
                this.act_report(`${where} is not there: the nearest folder on its way is shown`, true);
            }
        },
        // One file of the folder open, ticked and in view, whatever the list was narrowed to
        file_show: async function (name) {
            if (this.items_shown.some(v => v.name === name) === false) {
                this.filter = '';
                this.dot_file_led = this.dot_file_led || name.startsWith('.');
            }
            this.chosen = {[name]: true};
            await this.$nextTick();
            if (this.$refs.list) {
                await this.$refs.list.row_draw(name);
            }
            const row = this.$el.querySelector('tbody tr.chosen');
            if (row !== null) {
                row.scrollIntoView({block: 'center'});
            }
        },
        click_dot_files: function () {
            dot_files.set(this.show_dot_files === false);
            this.dot_file_led = false;
        },
        // One quiet read for all that lands within a second
        reread_soon: function () {
            if (this.reread_timer !== null) {
                return;
            }
            const self = this;
            this.reread_timer = setTimeout(function () {
                self.reread_timer = null;
                self.reread();
            }, REREAD_MS);
        },
        // The folder shown, read again in place: nothing greys, the bar keeps what it said, and
        // a tick stays on a name that is still there. A walk elsewhere meanwhile wins; a read
        // under way may have started before the file was in, so this one waits for it.
        reread: async function () {
            const path = this.path;
            if (path === null) {
                return;
            }
            if (this.busy) {
                this.reread_soon();
                return;
            }
            try {
                const answer = await fetch(`${this.base}?path=${encodeURIComponent(path)}`, {cache: 'no-store'});
                const outcome = await answer.json();
                if ((answer.ok === false) || (this.path !== path) || this.busy) {
                    return;
                }
                this.items = outcome.items;
                this.now = Date.now();
                for (const name of Object.keys(this.chosen)) {
                    if (outcome.items.some(v => v.name === name) === false) {
                        delete this.chosen[name];
                    }
                }
            }
            catch {
                // The next landing reads it again
            }
        },
        report: function (note, bad) {
            this.note = note;
            this.bad = bad;
        },
        // A folder just opened, from its first row
        top_show: function () {
            top_in_view(this.$el);
        },
        // Every walk to another folder comes here: an open file with changes asks first. One that
        // is only named, no row or crumb of this list, may be a file, or be there no more.
        go: function (where, named, read) {
            if ((this.open_file !== null) && this.dirty) {
                this.leave_to = [where, named, read];
                this.edit_ask = 'leave';
                return;
            }
            this.file_forget();
            if (named === true) {
                this.open_nearest(where, read);
                return;
            }
            this.open(where);
        },
        refresh: function () {
            if (this.open_file === null) {
                this.open(this.path);
                return;
            }
            if (this.dirty) {
                this.edit_ask = 'reload';
                return;
            }
            this.file_open(this.open_file);
        },
        // Text small enough to hold in a page is opened here; everything else in a tab of its own
        is_editable: function (item) {
            return (item.kind === 'file') && (item.size !== null) && (item.size <= EDIT_MAX_BYTES) && (RE_NOT_TEXT.test(item.name) === false);
        },
        // A plain click opens the file here; a click with a key held, or a middle click, keeps
        // what a link does
        name_click: function (item, event) {
            if ((this.is_editable(item) === false) || event.ctrlKey || event.metaKey || event.shiftKey || (event.button !== 0)) {
                return;
            }
            event.preventDefault();
            this.file_open(item);
        },
        download_one: function (file) {
            return `${this.base}/file${url_path(file.path)}`;
        },
        // Where a rendered file's links and pictures lead, by their paths on the disk
        path_url: function (path) {
            return `${this.open_root}${url_path(path)}`;
        },
        picture_url: function (path) {
            return this.download_one({path});
        },
        link_open: function (path) {
            this.go(path, true, true);
        },
        click_rendered: function () {
            this.rendered_text = this.editor ? this.editor.state.doc.toString() : this.original_text;
            this.is_rendered = true;
            storage_set(RENDERED_KEY, 'true');
        },
        // The editor is made the first time its text is asked for, and kept with its edits
        click_markdown: async function () {
            this.is_rendered = false;
            storage_set(RENDERED_KEY, 'false');
            if (!this.editor) {
                await this.editor_make(this.original_text);
            }
        },
        // The host's acts a file has: by its name, or by its first bytes once they are read
        acts_of: function (file) {
            const head = this.heads[file_key_of(file)];
            return (Array.isArray(this.acts) ? this.acts : []).filter(v => ((v.names instanceof RegExp) && v.names.test(file.name)) || ((typeof v.head === 'string') && (head !== undefined) && head.startsWith(v.head)));
        },
        // The first bytes of a file, for the acts that know a file by them and not by its name,
        // read once: the bytes the longest head needs, as a range; a file shorter than that has
        // none of them
        head_read: async function (file) {
            const acts = (Array.isArray(this.acts) ? this.acts : []).filter(v => (typeof v.head === 'string') && (((v.names instanceof RegExp) && v.names.test(file.name)) === false));
            const length = Math.max(0, ...acts.map(v => v.head.length));
            const key = file_key_of(file);
            if ((length === 0) || (this.heads[key] !== undefined) || (file.size === null) || (file.size < length)) {
                return;
            }
            this.heads[key] = '';
            try {
                const answer = await fetch(this.download_one(file), {cache: 'no-store', headers: {range: `bytes=0-${length - 1}`}});
                if (answer.ok === false) {
                    throw new Error(`the server answered ${answer.status}`);
                }
                this.heads[key] = head_text_of(new Uint8Array(await answer.arrayBuffer()));
            }
            catch {
                // Read again the next time it is ticked
                delete this.heads[key];
            }
        },
        // A file of the root folder is named /a, not //a
        click_act: function (act, file) {
            if (act.refusal === undefined) {
                this.$emit('act', {act: act.act, path: file.path.replace(/^\/\/+/, '/'), name: file.name, size: file.size, mtime_ms: file.mtime_ms});
            }
        },
        file_open: async function (item) {
            const path = (item.path === undefined) ? `${this.path}/${item.name}` : item.path;
            this.editor_destroy();
            this.open_file = {name: item.name, path, size: item.size, mtime_ms: item.mtime_ms, state: 'loading', error: ''};
            this.edit_ask = '';
            this.edit_report('', false);
            this.dirty = false;
            this.language = language_of(item.name);
            this.is_rendered = this.can_render && (storage_get(RENDERED_KEY) !== 'false');
            let bytes;
            try {
                const answer = await fetch(this.download_one(this.open_file), {cache: 'no-store'});
                if (answer.ok === false) {
                    const said = await answer.json().catch(() => null);
                    throw new Error((said === null) ? `the server answered ${answer.status}` : said.error);
                }
                bytes = new Uint8Array(await answer.arrayBuffer());
            }
            catch (error) {
                this.open_file.state = 'error';
                this.open_file.error = error.message;
                this.is_rendered = false;
                return;
            }
            // A zero byte near the start is a file that is not text, whatever its name says; its
            // first bytes say what it is to the host's acts
            if (bytes.subarray(0, 8000).includes(0)) {
                this.heads[file_key_of(this.open_file)] = head_text_of(bytes.subarray(0, 64));
                this.open_file.state = 'binary';
                this.is_rendered = false;
                return;
            }
            this.original_text = new TextDecoder('utf-8').decode(bytes);
            this.rendered_text = this.original_text;
            this.open_file.size = bytes.length;
            this.open_file.state = 'ready';
            this.is_rendered = this.is_rendered && this.can_render;
            if (this.is_rendered === false) {
                await this.editor_make(this.original_text);
            }
        },
        file_close: function () {
            if (this.dirty) {
                this.edit_ask = 'close';
                return;
            }
            this.file_forget();
        },
        file_forget: function () {
            this.editor_destroy();
            this.open_file = null;
            this.dirty = false;
            this.edit_ask = '';
            this.edit_report('', false);
        },
        // What a question about unsaved changes does when the answer is to drop them
        discard: function (asked) {
            this.dirty = false;
            this.edit_ask = '';
            if (asked === 'close') {
                this.file_forget();
                return;
            }
            if (asked === 'leave') {
                this.go(...this.leave_to);
                return;
            }
            this.file_open(this.open_file);
        },
        save_then_go: async function () {
            const asked = this.edit_ask;
            const ok = await this.save(false);
            if (ok) {
                this.discard(asked);
            }
        },
        // The text goes back the way a copied file goes in, over the one that is there. What was
        // changed on the machine since it was read here is not written over without a word.
        save: async function (overwrite) {
            if (this.saving || (this.editor === null)) {
                return false;
            }
            const file = this.open_file;
            const dir = file.path.slice(0, file.path.lastIndexOf('/')) || '/';
            this.saving = true;
            this.edit_report('saving…', false);
            try {
                if (overwrite !== true) {
                    const now = await this.file_stat(dir, file.name);
                    if ((now !== null) && ((now.mtime_ms !== file.mtime_ms) || (now.size !== file.size))) {
                        this.edit_ask = 'conflict';
                        this.edit_report('', false);
                        return false;
                    }
                }
                const text = this.editor.state.doc.toString();
                const answer = await fetch(`${this.base}/upload?dir=${encodeURIComponent(dir)}&name=${encodeURIComponent(file.name)}`, {method: 'POST', body: new Blob([text], {type: 'text/plain'})});
                const outcome = await answer.json();
                if (answer.ok === false) {
                    this.edit_report(outcome.error, true);
                    return false;
                }
                this.original_text = text;
                this.dirty = false;
                this.edit_ask = '';
                const now = await this.file_stat(dir, file.name);
                if (now !== null) {
                    file.mtime_ms = now.mtime_ms;
                    file.size = now.size;
                }
                this.edit_report(`saved · ${format_bytes(outcome.bytes)}`, false);
                return true;
            }
            catch (error) {
                this.edit_report(error.message || 'the answer never came back', true);
                return false;
            }
            finally {
                this.saving = false;
            }
        },
        // What the machine says about one file now, from a read of its folder
        file_stat: async function (dir, name) {
            const answer = await fetch(`${this.base}?path=${encodeURIComponent(dir)}`, {cache: 'no-store'});
            if (answer.ok === false) {
                return null;
            }
            const outcome = await answer.json();
            return outcome.items.find(v => v.name === name) || null;
        },
        edit_report: function (note, bad) {
            this.edit_note = note;
            this.edit_bad = bad;
        },
        // CodeMirror is loaded the first time a file is opened, and not before: most visits to
        // this tab never open one
        editor_make: async function (text) {
            const cm = (await import('codemirror')).default;
            this.cm = cm;
            this.look_part = new cm.Compartment();
            this.language_part = new cm.Compartment();
            this.wrap_part = new cm.Compartment();
            const self = this;
            const state = cm.EditorState.create({
                doc: text,
                extensions: [
                    cm.basicSetup,
                    cm.keymap.of([cm.indentWithTab, {key: 'Mod-s', preventDefault: true, run: function () {
                        self.save(false);
                        return true;
                    }}]),
                    this.look_part.of(this.look_of(cm)),
                    this.language_part.of(this.language_of(cm)),
                    this.wrap_part.of(this.wrap ? cm.EditorView.lineWrapping : []),
                    cm.EditorView.updateListener.of(function (update) {
                        if (update.docChanged) {
                            self.dirty = editor_changed(update.state.doc, self.original_text);
                        }
                    }),
                ],
            });
            this.editor_destroy();
            this.editor = new cm.EditorView({state, parent: this.$refs.editor});
            this.editor.focus();
        },
        editor_destroy: function () {
            if ((this.editor !== undefined) && (this.editor !== null)) {
                this.editor.destroy();
            }
            this.editor = null;
        },
        // The editor wears the page's own colours, so it follows the theme switch like the rest
        look_of: function (cm) {
            const dark = (this.theme === 'dark');
            return [
                cm.EditorView.theme({
                    '&': {height: '100%', backgroundColor: 'var(--code)', color: 'var(--fg)'},
                    '&.cm-focused': {outline: 'none'},
                    '.cm-scroller': {fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', fontSize: '13px'},
                    '.cm-gutters': {backgroundColor: 'var(--panel)', color: 'var(--muted)', borderRight: '1px solid var(--line)'},
                    '.cm-activeLine, .cm-activeLineGutter': {backgroundColor: 'var(--hover)'},
                    '.cm-cursor': {borderLeftColor: 'var(--fg)'},
                    '&.cm-focused .cm-selectionBackground, .cm-selectionBackground, ::selection': {backgroundColor: 'color-mix(in srgb, var(--accent) 28%, transparent)'},
                    '.cm-panels': {backgroundColor: 'var(--bg)', color: 'var(--fg)'},
                }, {dark}),
                cm.syntaxHighlighting(dark ? olive_highlight(cm) : cm.defaultHighlightStyle),
            ];
        },
        language_of: function (cm) {
            const make = cm.languages[this.language];
            return (make === undefined) ? [] : make();
        },
        editor_look: function () {
            if (this.editor) {
                this.editor.dispatch({effects: this.look_part.reconfigure(this.look_of(this.cm))});
            }
        },
        editor_language: function () {
            if (this.editor) {
                this.editor.dispatch({effects: this.language_part.reconfigure(this.language_of(this.cm))});
            }
        },
        editor_wrap: function () {
            if (this.editor) {
                this.editor.dispatch({effects: this.wrap_part.reconfigure(this.wrap ? this.cm.EditorView.lineWrapping : [])});
            }
        },
        mtime_title: function (item) {
            return (item.mtime_ms === null) ? '' : new Date(item.mtime_ms).toLocaleString('en-GB', {dateStyle: 'long', timeStyle: 'medium'});
        },
        sort_by: function (key) {
            this.sort_desc = (this.sort === key) ? this.sort_desc === false : key !== 'name';
            this.sort = key;
        },
        // The bar turns into the one question; its field is where the typing goes
        mode_open: function (mode) {
            this.mode = mode;
            this.ask_found = null;
            this.act_report('', false);
            if (mode === 'folder') {
                this.folder_name = '';
            }
            if (mode === 'move') {
                this.move_to = this.path;
            }
            // Each time on the first machine offered, the one shown, never the last one picked:
            // a machine kept from a copy before is one nobody looks at the next time
            if (mode === 'copy') {
                this.copy_dir = this.path;
                this.copy_disk = this.targets[0].value;
                this.lately = lately_read();
            }
            const self = this;
            this.$nextTick(function () {
                // Delete asks with buttons alone; it has no field to type in
                if (self.$refs.ask) {
                    self.$refs.ask.focus();
                    self.$refs.ask.select();
                }
            });
        },
        // A long path shows its end, where the open folder is; the start is a scroll away
        crumbs_end: function () {
            const self = this;
            this.$nextTick(function () {
                const crumbs = self.$refs.crumbs;
                if (crumbs) {
                    crumbs.scrollLeft = crumbs.scrollWidth;
                }
            });
        },
        edit_start: function () {
            this.typed = (this.path === null) ? '' : this.path;
            this.editing = true;
            const self = this;
            this.$nextTick(function () {
                if (self.$refs.path_field) {
                    self.$refs.path_field.focus();
                    self.$refs.path_field.select();
                }
            });
        },
        edit_end: function () {
            this.editing = false;
            this.crumbs_end();
        },
        typed_open: function () {
            this.editing = false;
            this.go(this.typed, true);
        },
        // Only files from outside light the file manager up, and only with a folder shown; a drag
        // of text or a link is not a copy, and an open file takes no drop
        drag_over: function (event) {
            if ((this.can_take === false) || (this.open_file !== null) || (Array.from(event.dataTransfer.types).includes('Files') === false)) {
                return;
            }
            event.preventDefault();
            if (this.dragging === false) {
                this.drop_style = drop_style_of(this.$el.getBoundingClientRect());
                this.dragging = true;
            }
        },
        // Leaving for a part inside the file manager is not leaving it
        drag_leave: function (event) {
            if (this.$el.contains(event.relatedTarget) === false) {
                this.dragging = false;
            }
        },
        choose: function (item, on) {
            if (on) {
                this.chosen[item.name] = true;
            }
            else {
                delete this.chosen[item.name];
            }
        },
        row_chosen: function (item) {
            return (this.chosen[item.name] === true);
        },
        // The names ticked in the list; a name the filter hides keeps its tick
        chosen_set: function (names) {
            const shown = new Set(this.items_shown.map(v => v.name));
            const kept = Object.keys(this.chosen).filter(v => (shown.has(v) === false));
            this.chosen = Object.fromEntries(kept.concat(names).map(v => [v, true]));
        },
        row_click: function (item) {
            if (item.kind === 'dir') {
                this.open(`${this.path}/${item.name}`);
                return;
            }
            this.choose(item, this.chosen[item.name] !== true);
        },
        // A file opens in its own tab, served as what it is — a video plays and can seek. The
        // whole path is the address, so a page finds its style.css one name over.
        file_url: function (item) {
            return `${this.open_root}${url_path(`${this.path}/${item.name}`)}`;
        },
        // Enter asks as the button does, so what turns the button off stops Enter too
        rename: async function () {
            if (this.acting || this.offline || (this.new_name === '') || (this.new_name === this.chosen_names[0]) || (this.ask_refusal !== '')) {
                return;
            }
            await this.carry([[this.chosen_names[0], `${this.path}/${this.new_name}`]], 'renamed');
        },
        move: async function () {
            if (this.acting || this.offline || (this.move_to === '') || (this.move_to === this.path) || (this.ask_refusal !== '')) {
                return;
            }
            await this.carry(this.chosen_names.map(v => [v, `${this.move_to}/${v}`]), 'moved');
        },
        // Names of the folder shown carried one after another, each to its new place. A disk
        // replaces nothing: a name taken where it was to go stays here and the rest go on,
        // each being its own; any other refusal stops the rest, which would meet it too. When
        // some did not go, the question stays open with what was typed, the names that stay
        // keep their ticks, and the note says how many went and why the others did not.
        carry: async function (list, done_word) {
            this.acting = true;
            this.act_report('asking the disk…', false, true);
            const taken = [];
            let stopped = '';
            let done = 0;
            for (const [name, to] of list) {
                try {
                    await this.fs_call('rename', {from: `${this.path}/${name}`, to});
                    done++;
                }
                catch (error) {
                    if (RE_TAKEN.test(error.message) === false) {
                        stopped = error.message;
                        break;
                    }
                    taken.push(error.message);
                }
            }
            this.acting = false;
            if (done === list.length) {
                this.mode = '';
                await this.open(this.path);
                this.act_report(done_word, false);
                return;
            }
            await this.reread();
            this.act_report(rename_said(done_word, list.length, done, taken, stopped), true);
            const self = this;
            this.$nextTick(function () {
                if (self.$refs.ask) {
                    self.$refs.ask.focus();
                }
            });
        },
        remove: function () {
            return this.changes_run(this.chosen_names.map(v => ['delete', {path: `${this.path}/${v}`}]), 'deleted');
        },
        folder_make: async function () {
            await this.changes_run([['mkdir', {path: `${this.path}/${this.folder_name}`}]], 'made');
            if (this.act_bad === false) {
                this.folder_name = '';
            }
        },
        // One change after another, and the folder read again either way: what a stop in the
        // middle left standing is on the screen, not in somebody's guess
        changes_run: async function (list, done_word) {
            this.acting = true;
            this.act_report('asking the disk…', false, true);
            let said = [done_word, false];
            try {
                for (const [action, request] of list) {
                    await this.fs_call(action, request);
                }
            }
            catch (error) {
                said = [error.message, true];
            }
            finally {
                this.acting = false;
                if (said[1] === false) {
                    this.mode = '';
                }
                await this.open(this.path);
                this.act_report(said[0], said[1]);
            }
        },
        fs_call: async function (action, request) {
            const answer = await fetch(`${this.base}/${action}`, {method: 'POST', body: JSON.stringify(request)});
            if (answer.ok === false) {
                throw new Error((await answer.json()).error);
            }
        },
        // busy: the note is work going on, until the next one says how it ended
        act_report: function (note, bad, busy) {
            this.act_note = note;
            this.act_bad = bad;
            this.act_busy = (busy === true);
        },
        // A folder's dialog names each file by its way from the folder chosen: photos/2024/a.jpg
        picked: function (event) {
            this.take(Array.from(event.target.files).map(v => ({file: v, dir: v.webkitRelativePath.split('/').slice(0, -1).join('/')})), []);
            // The same file chosen twice in a row is two copies, and a picker that remembers
            // the last one would answer the second choice with nothing
            event.target.value = '';
        },
        dropped: function (event) {
            const taken = this.dragging;
            this.dragging = false;
            if (taken === false) {
                return;
            }
            event.preventDefault();
            this.transfer_take(event.dataTransfer);
        },
        // Ctrl+V with files or a folder in the clipboard, anywhere but a field or the editor: they
        // are copied here as a drop would be. A paste of text is left to the page.
        pasted: function (event) {
            if ((this.active === false) || (this.open_file !== null) || (this.can_take === false)) {
                return;
            }
            if ((event.target.closest !== undefined) && (event.target.closest('input, textarea, select, [contenteditable]') !== null)) {
                return;
            }
            if (Array.from(event.clipboardData.types).includes('Files') === false) {
                return;
            }
            event.preventDefault();
            this.transfer_take(event.clipboardData);
        },
        // A drop or a paste, read before the browser empties it: a folder file by file
        transfer_take: async function (transfer) {
            this.counting = {files: 0, bytes: 0, stop: false, shown: false};
            const counting = this.counting;
            const timer = setTimeout(function () {
                counting.shown = true;
            }, COUNTING_SHOWN_MS);
            const read = await data_transfer_read(transfer, true, this.counting);
            clearTimeout(timer);
            this.counting = null;
            if (read.stopped) {
                return;
            }
            this.queue.refuse(read.unread, 'not sent: the browser could not read it; a folder also goes by Upload folder');
            await this.take(read.files, read.dirs);
        },
        // Which files of an upload are there already, in the folder it goes into (there_in): the
        // folder is read, and every folder of the upload that is there. What cannot be read is
        // said in the question; a folder itself that cannot is no question: the upload meets
        // the same refusal, and says it. files: [{file, dir}]
        uploads_there: async function (path, files) {
            const listed = await this.fs_read(`?path=${encodeURIComponent(path)}`);
            if (listed === null) {
                return null;
            }
            const tops = new Set(files.map(v => v.dir.split('/')[0]).filter(v => v !== ''));
            const trees = {};
            for (const item of listed.items.filter(v => (v.kind === 'dir') && tops.has(v.name))) {
                const tree = await this.fs_read(`?tree=1&path=${encodeURIComponent(`${path}/${item.name}`)}`);
                trees[item.name] = ((tree === null) || tree.some(v => (v.type === 'error') && (v.path === undefined))) ? null : tree;
            }
            return there_in(files, listed.items, trees);
        },
        // An answer of the module's API, or null where there is none
        fs_read: async function (query) {
            try {
                const answer = await fetch(`${this.base}${query}`, {cache: 'no-store'});
                return answer.ok ? await answer.json() : null;
            }
            catch {
                return null;
            }
        },
        // Asks before files that are there are written over: 'keep' to copy the rest, 'over' to
        // write over them, '' for nothing to be copied. The questions wait one for another.
        there_asked: function (title, there) {
            const self = this;
            return new Promise(function (resolve) {
                self.there_asks.push(Object.assign({}, there, {id: Symbol('there_ask'), title, resolve}));
            });
        },
        there_answer: function (answer) {
            this.there_asks.shift().resolve(answer);
        },
        // One of the files asked about, as it is there or as the copy brings it: 1.2MB · 16 Oct 17:30
        there_file: function (row, key) {
            const file = (key === 'there') ? row : row.from;
            if (file === null) {
                return 'a folder';
            }
            if ((key === 'there') && (row.kind !== 'file')) {
                return (row.kind === 'other') ? 'no file' : `a ${(row.kind === 'dir') ? 'folder' : row.kind}`;
            }
            return [(file.size === null) ? '' : format_bytes(file.size), (file.mtime_ms === null) ? '' : format_date(file.mtime_ms)].filter(v => v !== '').join(' · ');
        },
        there_moment: function (row, key) {
            const file = (key === 'there') ? row : row.from;
            return (file === null) ? '' : this.mtime_title(file);
        },
        // Before a copy: does it fit on that disk, in bytes and in inodes (a file and a folder are
        // one each)? When not, the page asks: what fits, in the order they go, or nothing. A disk
        // that cannot say lets everything go. files: [{file, dir}]
        room_check: async function (path, files, dirs) {
            const folders = folders_all(files.map(v => v.dir).concat(dirs).filter(v => v !== ''));
            const bytes = files.reduce((sum, v) => sum + v.file.size, 0);
            const needs = files.reduce((sum, v) => sum + blocks_of(v.file.size), 0) + folders.length*BLOCK_BYTES;
            let room = null;
            try {
                const answer = await fetch(`${this.base}/room?path=${encodeURIComponent(path)}`, {cache: 'no-store'});
                room = answer.ok ? await answer.json() : null;
            }
            catch {
                room = null;
            }
            const inodes_short = (room !== null) && (room.inodes_free !== null) && (files.length + folders.length > room.inodes_free);
            if ((room === null) || ((needs <= room.bytes_free) && (inodes_short === false))) {
                return {files, dirs};
            }
            const fit = files_that_fit(files, room);
            const said = [`Not room enough on ${this.title ? this.title : 'this disk'} for all of it.`];
            said.push(`${format_bytes(room.bytes_free)} free, this needs ${format_bytes(needs)}.`);
            if (room.inodes_free !== null) {
                said.push(`Inodes: ${files.length + folders.length} needed, ${room.inodes_free} free.`);
            }
            this.room_ask = {files: files.length, bytes, text: said.join(' '), fit_files: fit.files.length, fit_bytes: fit.bytes};
            const self = this;
            const yes = await new Promise(function (resolve) {
                self.room_resolve = resolve;
            });
            this.room_ask = null;
            return yes ? {files: fit.files, dirs: []} : null;
        },
        room_answer: function (yes) {
            this.room_resolve(yes);
        },
        // Choosing is the act, and the copy follows it, into the folder shown now. files: [{file,
        // dir}], `dir` the way under this folder. The files join Uploads at once; when their turn
        // comes their folders are made first, the deepest of each branch the way mkdir -p does:
        // a container's disk writes a file only into a folder that is there, and an empty folder
        // has no file to bring it. Only empty folders, with no file to wait for, are made now.
        take: async function (files_asked, dirs_asked) {
            const path = this.path;
            const there = (files_asked.length > 0) ? await this.uploads_there(path, files_asked) : null;
            let wanted = files_asked;
            if ((there !== null) && ((there.there > 0) || (there.unsure.length > 0))) {
                const answer = await this.there_asked(`Upload to ${(path === '/') ? '/' : path.split('/').pop()}`, there);
                if (answer === '') {
                    return;
                }
                wanted = (answer === 'keep') ? there.rest : files_asked;
            }
            const sorted = wanted.slice().sort((a, b) => file_label(a).localeCompare(file_label(b), undefined, {numeric: true}));
            const room = await this.room_check(path, sorted, dirs_asked);
            if (room === null) {
                return;
            }
            const files = room.files;
            const dirs = room.dirs;
            const made = folders_deepest(files.map(v => v.dir).concat(dirs).filter(v => v !== ''));
            // A folder's names come in the order the disk keeps them: they go A to Z, by path
            const list = files.map(v => ({file: v.file, dir: (v.dir === '') ? path : `${path}/${v.dir}`, label: file_label(v)}));
            if (list.length > 0) {
                this.queue.take(list, {path, folders: made});
                return;
            }
            const why = await this.queue.folders_make(path, made);
            this.act_report((why === '') ? `${made.length} ${plural(made.length, 'folder', 'folders')} made` : why, (why !== ''));
        },
        // One copy for each file or folder ticked, into the folder named on the machine picked, all
        // asked for at once: the host holds them together against the room there is, and runs them
        // one after another. What they would write over is asked first.
        copy_start: async function () {
            if (this.acting || (this.copy_disk === '') || (this.copy_dir === '') || this.copy_here || (this.ask_refusal !== '')) {
                return;
            }
            const from = {disk: this.disk, dir: this.path, names: this.chosen_names};
            const to = {disk: this.copy_disk, dir: this.copy_dir};
            const title = `Copy ${this.chosen_text} to ${this.target_label(to.disk)}`;
            this.acting = true;
            this.act_report('looking what is there already…', false, true);
            let said = '';
            try {
                const there = await this.transfers_ask('/there', {from, to});
                this.act_report('', false);
                const answer = (there.there > 0) ? await this.there_asked(title, there) : 'over';
                if (answer === '') {
                    return;
                }
                this.act_report('asking for the copies…', false, true);
                const names = from.names.filter(v => (answer === 'over') || (there.taken.includes(v) === false));
                if (names.length > 0) {
                    await this.transfers_ask('', {from: {disk: from.disk, dir: from.dir, names}, to, there: answer});
                }
                lately_keep(to);
                this.mode = '';
                this.chosen = {};
            }
            catch (error) {
                said = error.message;
            }
            finally {
                this.acting = false;
                this.act_report(said, (said !== ''));
                await this.transfers_read();
            }
            this.$nextTick(this.copies_look);
        },
        // The question of copies that do not fit, in words, from the first of them: what it says of
        // the room is of all
        copy_ask: function (items) {
            const [first] = items;
            const {bytes_free, inodes_free, bytes, files, fit_bytes, fit_files, fits} = first.short;
            const where = this.target_label(first.to.disk);
            const said = fits ? [`There is room on ${where} for all of it now.`] : [`Not room enough on ${where} for all of it.`];
            said.push(`${format_bytes(bytes_free)} free, this needs ${format_bytes(bytes)}.`);
            if ((inodes_free !== null) && (files >= inodes_free)) {
                said.push(`It has room for ${inodes_free.toLocaleString('en-US')} more files and folders.`);
            }
            return {
                id: first.batch,
                items,
                title: `Copy ${(items.length === 1) ? first.name : `${items.length} items`} ${this.transfer_where(first)}`,
                summary: `${files.toLocaleString('en-US')} ${plural(files, 'file', 'files')} · ${format_bytes(items.reduce((sum, v) => sum + v.size, 0))}`,
                text: said.join(' '),
                fits,
                fit_files,
                fit_bytes,
            };
        },
        copy_fit: function (ask) {
            return this.copy_answer(`/${ask.items[0].id}/fit`);
        },
        copy_refuse: async function (ask) {
            for (const item of ask.items) {
                await this.copy_answer(`/${item.id}/cancel`);
            }
        },
        copy_answer: async function (tail) {
            this.acting = true;
            try {
                await this.transfers_ask(tail, {});
            }
            catch (error) {
                this.act_report(error.message, true);
            }
            finally {
                this.acting = false;
                await this.transfers_read();
            }
        },
        // The machine picked with a press, its folders are the next to pick from. With the keys
        // each arrow picks another one, so they stay where they are.
        disk_picked: function () {
            if (this.disk_pressed) {
                this.$refs.ask.focus();
            }
        },
        // A folder copied into before: its machine and the folder, in one press
        lately_take: function (item) {
            this.copy_disk = item.disk;
            this.copy_dir = item.path;
        },
        transfers_ask: async function (tail, body) {
            const answer = await fetch(`${this.transfers}${tail}`, {method: 'POST', body: JSON.stringify(body)});
            const said = await answer.json().catch(() => null);
            if ((answer.ok === false) || (said === null)) {
                throw new Error((said === null) ? `the server answered ${answer.status}` : said.error);
            }
            return said;
        },
        // The panel says what was asked for. While it is out of view a line speaks for it, until
        // the panel is seen.
        copies_look: function () {
            const panel = this.$refs.copies;
            if (!panel || (panel.$el.getBoundingClientRect().bottom >= view_top(panel.$el))) {
                return;
            }
            this.copies_away = true;
            const seen = new IntersectionObserver(v => this.copies_seen(v, seen));
            seen.observe(panel.$el);
        },
        copies_seen: function (entries, seen) {
            if (entries.some(v => v.isIntersecting)) {
                this.copies_away = false;
                seen.disconnect();
            }
        },
        // What the host says about the copies; asked again every second while one is under way, or
        // asks: another page may have answered, or there is room by now.
        // A copy that lands in the folder shown, or under it, reads the folder again; a small one
        // is over before it was ever read under way.
        transfers_read: async function () {
            clearTimeout(this.transfers_timer);
            if (!this.transfers) {
                return;
            }
            try {
                const answer = await fetch(this.transfers, {cache: 'no-store'});
                if (answer.ok) {
                    const before = this.transfer_items;
                    const read = await answer.json();
                    this.transfer_items = read.items;
                    this.transfers_paused = (read.paused === true);
                    const landed = this.transfer_items.filter(v => (v.phase === 'ok') && (v.to.disk === this.disk) && is_under(v.to.dir, this.path) && (before.some(vv => (vv.id === v.id) && (vv.phase === 'ok')) === false));
                    if (landed.length > 0) {
                        this.reread_soon();
                    }
                }
            }
            catch {
                // The next read tries again
            }
            if (this.transfer_going || (this.copy_asks.length > 0)) {
                this.transfers_timer = setTimeout(this.transfers_read, TRANSFERS_POLL_MS);
            }
        },
        // Pause and Resume are the host's: one copy goes at a time, for every machine
        transfers_pause: async function () {
            this.transfers_paused = true;
            await fetch(`${this.transfers}/pause`, {method: 'POST'});
            this.transfers_read();
        },
        transfers_resume: async function () {
            this.transfers_paused = false;
            await fetch(`${this.transfers}/resume`, {method: 'POST'});
            this.transfers_read();
        },
        // Cancel stops every copy of this disk, as it stops every upload: the ones in line first,
        // so none of them starts as the one under way ends
        transfers_cancel: async function () {
            const going = this.transfers_here.filter(transfer_going_of);
            const order = going.filter(v => v.phase === 'waiting').concat(going.filter(v => v.phase !== 'waiting'));
            for (const item of order) {
                await fetch(`${this.transfers}/${item.id}/cancel`, {method: 'POST'});
            }
            this.transfers_read();
        },
        // One copy given up: a row's ×. The row says so at once, and the host after it.
        transfer_cancel: async function (item) {
            item.phase = 'cancelled';
            await fetch(`${this.transfers}/${item.id}/cancel`, {method: 'POST'});
            this.transfers_read();
        },
        transfers_clear: async function () {
            await fetch(`${this.transfers}/clear`, {method: 'POST'});
            this.transfers_read();
        },
        target_label: function (name) {
            const found = Array.isArray(this.targets) ? this.targets.find(v => v.value === name) : undefined;
            return (found === undefined) ? name : found.label;
        },
        // Where a copy goes, or where it comes from, in a few words: the folder by its last name
        transfer_where: function (item) {
            if (item.from.disk === this.disk) {
                return `to ${this.target_label(item.to.disk)}, ${item.to.dir.split('/').filter(v => v !== '').pop() || '/'}`;
            }
            return `from ${this.target_label(item.from.disk)}`;
        },
        // The whole way of a copy, for its title, and what is said of it under that
        transfer_way: function (item) {
            const way = `${item.from.disk}:${item.from.path} → ${item.to.disk}:${item.to.dir}`;
            return (item.said === '') ? way : `${way}\n${item.said}`;
        },
        // A copy as its row says it: {item, where, title, share, said, tone, busy, size}, share
        // null for a row with no bar
        transfer_row: function (item) {
            const share = (item.size > 0) ? Math.min(1, item.received/item.size) : 0;
            const out = {item, where: (this.transfer_places.size === 1) ? '' : this.transfer_where(item), title: this.transfer_way(item), share: null, said: '', tone: '', busy: false, size: ''};
            if (item.size !== null) {
                out.size = ((item.phase === 'ok') || (item.received === 0)) ? format_bytes(item.size) : `${format_bytes(item.received)} of ${format_bytes(item.size)}`;
            }
            if (item.phase === 'ok') {
                out.said = 'done';
                out.tone = 'ok';
            }
            else if (item.phase === 'error') {
                out.said = item.said;
                out.tone = 'bad';
            }
            else if (item.phase === 'cancelled') {
                out.said = (item.said === '') ? 'stopped' : `stopped · ${item.said}`;
                out.tone = 'muted';
            }
            else if (item.size === null) {
                out.said = 'being counted…';
                out.tone = 'muted';
                out.busy = true;
            }
            else if (item.phase === 'waiting') {
                out.said = 'waits its turn';
                out.tone = 'muted';
            }
            else if (item.phase === 'retrying') {
                out.share = share;
                out.said = `trying again in ${item.wait_s}s`;
                out.tone = 'bad';
            }
            else {
                out.share = share;
                out.said = `${Math.floor(share*100)}%`;
            }
            return out;
        },
        // A copy that is over: where it went and how much; for a folder, how many files
        transfer_done: function (item) {
            const said = [this.transfer_where(item)];
            if (item.kind === 'dir') {
                said.push(`${item.files_done} ${plural(item.files_done, 'file', 'files')}`);
            }
            said.push(format_bytes(item.size), 'done');
            return said.join(' · ');
        },
        // The same, with what a folder's copy left out, each name and why, a line each
        transfer_done_title: function (item) {
            const names = ((item.left === undefined) || (item.left === null)) ? [] : item.left.names;
            return [this.transfer_done(item)].concat((item.said === '') ? [] : [item.said], names.map(v => `${v.path}: ${v.said}`)).join('\n');
        },
        copy_retry: function (item) {
            return `${item.said} — trying again in ${item.wait_s}s · ${format_bytes(item.sent)} of ${format_bytes(item.size)} is in`;
        },
    },
    mounted: function () {
        // The editor lives outside what vue watches: it is a large object that changes itself
        this.editor = null;
        this.open_nearest(this.start ? this.start : '');
        // A tab closed with an edit that is not saved asks first, the way a browser can
        const self = this;
        this.unload_guard = function (event) {
            if (self.dirty) {
                event.preventDefault();
            }
        };
        addEventListener('beforeunload', this.unload_guard);
        document.addEventListener('paste', this.pasted);
        // A timer is not something vue watches
        this.reread_timer = null;
        this.transfers_read();
    },
    unmounted: function () {
        removeEventListener('beforeunload', this.unload_guard);
        document.removeEventListener('paste', this.pasted);
        clearTimeout(this.reread_timer);
        this.editor_destroy();
        clearTimeout(this.transfers_timer);
    },
    // A tab kept aside stops asking about copies, and asks again when it is shown
    activated: function () {
        this.active = true;
        this.transfers_read();
    },
    deactivated: function () {
        this.active = false;
        clearTimeout(this.transfers_timer);
    },
};

// An element's top in view: its own scroll back at the start, and the nearest box that scrolls
// it (the window, with none) scrolled up to it when its top is above that box's
function top_in_view(element)
{
    element.scrollTop = 0;
    if (element.getBoundingClientRect().top < view_top(element)) {
        element.scrollIntoView({block: 'start'});
    }
}

// Where what is seen of an element begins, in the window: the top of the nearest box that
// scrolls it, 0 with none
function view_top(element)
{
    for (let at = element.parentElement; at !== null; at = at.parentElement) {
        const overflow = getComputedStyle(at).overflowY;
        if ((overflow === 'auto') || (overflow === 'scroll')) {
            return at.getBoundingClientRect().top;
        }
    }
    return 0;
}

// The part of the file manager in view, for the drop zone fixed over it
function drop_style_of(rect)
{
    const top = Math.max(0, rect.top);
    const left = Math.max(0, rect.left);
    const bottom = Math.min(innerHeight, rect.bottom);
    const right = Math.min(innerWidth, rect.right);
    return {top: `${top}px`, left: `${left}px`, width: `${Math.max(0, right - left)}px`, height: `${Math.max(0, bottom - top)}px`};
}

// Files from outside, dragged anywhere but over a field or an editor that takes them itself
function is_files_drag(event)
{
    if ((event.target.closest !== undefined) && (event.target.closest('input, textarea, [contenteditable]') !== null)) {
        return false;
    }
    return Array.from(event.dataTransfer.types).includes('Files');
}

// {file, dir: 'photos/2024'} -> 'photos/2024/a.jpg': a file by its way from the folder taken
function file_label(item)
{
    return (item.dir === '') ? item.file.name : `${item.dir}/${item.file.name}`;
}

// ['a/b/c', 'd'] -> ['a', 'a/b', 'a/b/c', 'd']: every folder on the way, once
function folders_all(dirs)
{
    const seen = new Set();
    for (const dir of dirs) {
        const parts = dir.split('/');
        for (let i = 1; i <= parts.length; i++) {
            seen.add(parts.slice(0, i).join('/'));
        }
    }
    return Array.from(seen);
}

// The files that find room on the disk, in the order they go: its bytes, less a hundredth, since a
// disk full to its last byte stops whatever else writes there, and its inodes, a folder one each. One
// too big is passed over, and those after it that fit go, as in a copy between machines
// (transfer_fit). A file takes whole blocks of a disk, and a folder one.
function files_that_fit(files, room)
{
    const out = {files: [], bytes: 0};
    const folders = new Set();
    const bytes_max = room.bytes_free*0.99;
    let taken = 0;
    for (const item of files) {
        const fresh = folders_all((item.dir === '') ? [] : [item.dir]).filter(v => folders.has(v) === false);
        const inodes = out.files.length + folders.size + fresh.length + 1;
        const needs = blocks_of(item.file.size) + fresh.length*BLOCK_BYTES;
        if ((taken + needs > bytes_max) || ((room.inodes_free !== null) && (inodes > room.inodes_free))) {
            continue;
        }
        for (const dir of fresh) {
            folders.add(dir);
        }
        taken += needs;
        out.files.push(item);
        out.bytes += item.file.size;
    }
    return out;
}

function blocks_of(size)
{
    return Math.ceil(size/BLOCK_BYTES)*BLOCK_BYTES;
}

// ['a', 'a/b', 'a/b/c', 'd'] -> ['a/b/c', 'd']: each folder no other one is inside of
function folders_deepest(dirs)
{
    const unique = Array.from(new Set(dirs));
    return unique.filter(v => unique.every(vv => (vv.startsWith(`${v}/`) === false)));
}

// "Dockerfile", "nginx.conf", "app.test.js" -> the language to highlight it as
function language_of(name)
{
    const lower = name.toLowerCase();
    if ((lower === 'dockerfile') || lower.startsWith('dockerfile.') || lower.endsWith('.dockerfile')) {
        return 'dockerfile';
    }
    if ((lower === 'makefile') || lower.startsWith('.bash') || (lower === '.profile') || (lower === '.zshrc')) {
        return 'shell';
    }
    if (lower.includes('nginx') && lower.endsWith('.conf')) {
        return 'nginx';
    }
    const extension = lower.includes('.') ? lower.slice(lower.lastIndexOf('.') + 1) : '';
    return (LANGUAGE_BY_EXTENSION[extension] === undefined) ? 'text' : LANGUAGE_BY_EXTENSION[extension];
}

// What a word is, in Olive 3's colours for the dark theme, as the Config editor has them: words
// of the language the accent's text, strings green, numbers and constants orange, comments and
// punctuation the quiet text, what is wrong or taken out red; made once, as CodeMirror makes a
// class for each
let olive_highlight_made = null;
function olive_highlight(cm)
{
    if (olive_highlight_made === null) {
        const t = cm.tags;
        olive_highlight_made = cm.HighlightStyle.define([
            {tag: [t.keyword, t.operatorKeyword, t.modifier, t.propertyName, t.attributeName, t.tagName], color: 'var(--link)'},
            {tag: [t.string, t.special(t.string), t.regexp, t.inserted], color: 'var(--run)'},
            {tag: [t.number, t.bool, t.null, t.atom, t.constant(t.name), t.standard(t.name), t.typeName, t.className, t.changed], color: 'var(--busy-text)'},
            {tag: [t.comment, t.meta, t.punctuation, t.processingInstruction], color: 'var(--muted)'},
            {tag: [t.invalid, t.deleted], color: 'var(--bad)'},
            {tag: t.heading, color: 'var(--fg)', fontWeight: 'bold'},
            {tag: t.strong, fontWeight: 'bold'},
            {tag: t.emphasis, fontStyle: 'italic'},
            {tag: t.strikethrough, textDecoration: 'line-through'},
            {tag: [t.link, t.url], color: 'var(--link)', textDecoration: 'underline'},
        ]);
    }
    return olive_highlight_made;
}

// Whether the text differs from what was read; the length first, so a keystroke in a big file
// does not copy the whole of it every time
function editor_changed(doc, original)
{
    if (doc.length !== original.length) {
        return true;
    }
    return doc.toString() !== original;
}

// A copy between machines still to come: in line, under way, or paused halfway
function transfer_going_of(item)
{
    return ['waiting', 'copying', 'retrying', 'paused'].includes(item.phase);
}

// Whether a path is the folder itself or something in it, however deep; null for no folder
function is_under(path, dir)
{
    return (dir !== null) && `${path}/`.startsWith((dir === '/') ? '/' : `${dir}/`);
}

function plural(count, one, many)
{
    return (count === 1) ? one : many;
}

// A file as its first bytes are kept: the same path, size and time are the same bytes
function file_key_of(file)
{
    return `${file.path} ${file.size} ${file.mtime_ms}`;
}

// Bytes as text, a byte a character, as an act's head is written: 'SQLite format 3\u0000'
function head_text_of(bytes)
{
    return String.fromCharCode(...bytes);
}

// A disk path as a url path: each name encoded, the slashes kept
function url_path(text)
{
    return text.split('/').map(encodeURIComponent).join('/');
}

// The age of a thing, said in its one biggest unit: a file from years back does not need its
// minutes read out. format_ms is for the short ranges, where every part still matters.
// A date ahead of now — a machine's clock standing ahead, a file dated forward on purpose —
// is said as "in …" rather than clamped into the past.
function format_ms_ago(ms)
{
    if (ms < -500) {
        return `in ${age_text(-ms)}`;
    }
    return `${age_text(ms)} ago`;
}

// When a file was written, where two dates stand side by side: 16 Oct 17:30, with the year when
// it is another one
function format_date(ms)
{
    const date = new Date(ms);
    const year = (date.getFullYear() === new Date().getFullYear()) ? '' : ` ${date.getFullYear()}`;
    return `${date.getDate()} ${date.toLocaleString('en', {month: 'short'})}${year} ${date.toTimeString().slice(0, 5)}`;
}

// The folders copied into lately, the newest first: [{disk, dir}]. What was kept another way, or
// by hand, is none.
function lately_read()
{
    try {
        const kept = JSON.parse(storage_get(LATELY_KEY) || '[]');
        return kept.filter(v => (typeof v.disk === 'string') && (typeof v.dir === 'string')).slice(0, LATELY_KEPT);
    }
    catch {
        return [];
    }
}

function lately_keep(place)
{
    const others = lately_read().filter(v => (v.disk !== place.disk) || (v.dir !== place.dir));
    storage_set(LATELY_KEY, JSON.stringify([place, ...others].slice(0, LATELY_KEPT)));
}

function age_text(ms)
{
    const total = Math.max(0, Math.round(ms/1000));
    if (total < 60) {
        return `${total}s`;
    }
    if (total < 3600) {
        return `${Math.floor(total/60)}m`;
    }
    if (total < 86400) {
        return `${Math.floor(total/3600)}h`;
    }
    if (total < 86400*365) {
        return `${Math.floor(total/86400)}d`;
    }
    return `${Math.floor(total/86400/365)}y`;
}

function format_bytes(bytes)
{
    if (typeof bytes !== 'number') {
        return 'unknown';
    }
    const names = ['B', 'KB', 'MB', 'GB', 'TB', 'PB'];
    const step = Math.min(names.length - 1, Math.max(0, Math.floor(Math.log(Math.max(1, bytes))/Math.log(1024))));
    const value = bytes/Math.pow(1024, step);
    return `${value.toFixed(((step === 0) || (value >= 100)) ? 0 : 1)}${names[step]}`;
}

function format_ms(ms)
{
    if (ms < 1000) {
        return `${Math.max(0, Math.round(ms))}ms`;
    }
    const total = Math.max(0, Math.round(ms/1000));
    const days = Math.floor(total/86400);
    const hours = Math.floor(total % 86400/3600);
    const minutes = Math.floor(total % 3600/60);
    const seconds = total % 60;
    const items = [];
    if (days > 0) {
        items.push(`${days}d`);
    }
    if (hours > 0) {
        items.push(`${hours}h`);
    }
    if (minutes > 0) {
        items.push(`${minutes}m`);
    }
    if (items.length < 2) {
        items.push(`${seconds}s`);
    }
    return items.join(' ');
}

export default file_manager;
