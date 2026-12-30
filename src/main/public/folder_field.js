import dot_files from './dot_files.js';

// The folders that stand in the list at once; a longer one is narrowed by typing on
const SHOWN = 100;

// How a machine's disk refuses a folder, and how a container's find does
const RE_NOT_THERE = /\bENOENT\b|^find: .*: No such file or directory/;
const RE_IS_FILE = /\bENOTDIR\b|^find: .*: Not a directory/;
// "remote laptop: EACCES: permission denied, scandir '/root'": what the disk said, by itself
const RE_DISK_SAID = /^(?:remote \S+: )?(?:E[A-Z]+|find: .*): ([^,]+)/;
// "vps2 is not connected": the machine by the name the config has, not the one it is shown by
const RE_AWAY = /^\S+ is not connected$/;

const ICONS = {
    dir: '<path d="M3 6.5A1.5 1.5 0 0 1 4.5 5H9l2 2h8.500A1.500 1.500 0 0 1 21 8.500v9a1.500 1.500 0 0 1-1.500 1.500h-15A1.500 1.500 0 0 1 3 17.500z"/>',
    home: '<path d="M4 11l8-7 8 7v8.500a.500.500 0 0 1-.500.500H15v-6H9v6H4.500a.500.500 0 0 1-.500-.500z"/>',
    lately: '<circle cx="12" cy="12" r="8.500"/><path d="M12 7.500V12l3 2"/>',
    up: '<path d="M12 19V5M5 12l7-7 7 7"/>',
    use: '<path d="M5 12l5 5 9-10"/>',
};

// Each field's list has an id of its own, for a screen reader to find it by
let made = 0;

// A field for a folder of one machine, whose folders stand under it to be picked: those of the
// folder written so far, narrowed by what comes after its last /. A click on one goes into it, and
// so does Enter or Tab on the one marked: the arrows mark one, and a name begun marks the first it
// fits. Enter with none marked is the form's. Attributes (id, placeholder) go to the input.
//
//     v-model      the folder's path, with no / at its end
//     base         where that machine's folders are read, as its Files reads them; '' while no
//                  machine is picked, and the field is an input alone
//     where        the machine's name, said over its folders
//     none_says    what comes of a folder that is not there: 'the copy makes it'
//     use_row      a row takes the folder as it is written so far and closes the list: for a form
//                  whose button is not beside the field, but where the list lies
//     empty        the form is after a folder with nothing in it, or one to be made
//     own          of these, the folder the thing it changes has now: what is in it was put there
//                  by that thing
//     full         the form takes a path from / alone: one written from ~/ is made one
//     files_say    for a form that is after the files in the folder: files_say(names, part), what
//                  is to be said of them, part a pattern of their names, *.log, or ''
//     lately       places to offer first, while nothing is written: [{key, path, label}], the
//                  label standing beside the path
//     beside       while nothing is written, the folders beside the one given are offered too, under
//                  those in it: another year, another project, where a thing is most often moved to
//
// Emits: update:modelValue(path); found({path, is, why}), what is at the path, each time the list
// is closed and nothing more is written: is 'dir', 'not_empty' for one a form after an empty one
// cannot take, 'file', 'none', 'closed' for one that may not be read, or '' while it is not known,
// why its words for the last two; lately(item), one of the places offered was picked; enter;
// escape, with no list open to close
const folder_field = {
    inheritAttrs: false,
    template: `
<span class="folder-field">
    <input ref="input" v-bind="$attrs" :value="text" type="text" role="combobox" aria-autocomplete="list" aria-haspopup="listbox" :aria-expanded="String(open)" :aria-controls="list_id" :aria-activedescendant="((marked === null) ? null : row_id(marked))" spellcheck="false" autocomplete="off" autocapitalize="none" enterkeyhint="go" @input="typed" @focus="list_open" @click="list_open" @blur="list_close" @keydown="key_input">
    <!-- A press in the list leaves the keys in the field -->
    <span v-if="open" :id="list_id" ref="list" popover="manual" class="item-menu menu-pop-list folder-list" role="listbox" :aria-label="title" @mousedown.prevent>
        <template v-if="(rows_lately.length > 0)">
            <span class="folder-list-head">Lately</span>
            <button v-for="row of rows_lately" :id="row_id(row)" :key="row.key" type="button" role="option" tabindex="-1" :class="{marked: (row.key === mark)}" :aria-selected="String(row.key === mark)" :title="row.name" @click="take(row)"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true" v-html="ICONS.lately"/><span class="folder-list-place"><span>{{ row.name }}</span><span class="muted">{{ row.label }}</span></span></button>
        </template>
        <span class="folder-list-head">{{ title }}</span>
        <button v-for="row of rows_folders" :id="row_id(row)" :key="row.key" type="button" role="option" tabindex="-1" :class="{marked: (row.key === mark)}" :aria-selected="String(row.key === mark)" :title="row.name" @click="take(row)"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" v-html="ICONS[row.kind]"/><span class="folder-list-name" :class="{whole: (row.kind !== 'dir')}">{{ row.name }}</span></button>
        <span v-if="(says !== '')" class="folder-list-says"><span v-if="reading" class="spin"/>{{ says }}</span>
        <template v-if="(rows_beside.length > 0)">
            <span class="folder-list-head">Beside it, in {{ up }}</span>
            <button v-for="row of rows_beside" :id="row_id(row)" :key="row.key" type="button" role="option" tabindex="-1" :class="{marked: (row.key === mark)}" :aria-selected="String(row.key === mark)" :title="row.name" @click="take(row)"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" v-html="ICONS.dir"/><span class="folder-list-name">{{ row.name }}</span></button>
        </template>
    </span>
</span>
`,
    props: {
        modelValue: {type: String, required: true},
        base: {type: String, required: true},
        where: {type: String, default: ''},
        none_says: {type: String, default: ''},
        use_row: {type: Boolean, default: false},
        empty: {type: Boolean, default: false},
        own: {type: String, default: ''},
        full: {type: Boolean, default: false},
        files_say: {type: Function, default: null},
        lately: {type: Array, default: () => []},
        beside: {type: Boolean, default: false},
    },
    emits: ['update:modelValue', 'found', 'lately', 'enter', 'escape'],
    data: function () {
        made++;
        return {
            ICONS,
            list_id: `folder-list-${made}`,
            // As it stands in the input: a folder given from outside, or picked, ends with a /,
            // so what is in it is listed
            text: folder_text(this.modelValue, this.files_say !== null),
            // Nothing was written or picked since the folder was given
            given: true,
            open: false,
            // The key of the row marked, '' for none
            mark: '',
            // The folders read, by how each is written, as folder_listed gives them; null for one
            // being read
            read: {},
        };
    },
    computed: {
        // The folder written so far, and what is written after it
        dir: function () {
            return (this.text === '~') ? '~/' : this.text.slice(0, this.text.lastIndexOf('/') + 1);
        },
        part: function () {
            return (this.text === '~') ? '' : this.text.slice(this.dir.length);
        },
        // What is written last is no folder's name but a pattern of the files'
        is_pattern: function () {
            return (this.files_say !== null) && this.part.includes('*');
        },
        listing: function () {
            return this.read[this.dir] || null;
        },
        reading: function () {
            return this.listing === null;
        },
        // Where the folders listed are: as the machine says it, once it has
        dir_path: function () {
            return (this.reading || (this.listing.is !== 'dir')) ? folder_path(this.dir || '~') : this.listing.path;
        },
        title: function () {
            return `Folders in ${this.dir_path}${(this.where === '') ? '' : ` on ${this.where}`}`;
        },
        // Those whose name begins as written, then those that hold it further on. One with a dot
        // before its name shows once a dot is written, or where Files shows them.
        folders: function () {
            if (this.reading) {
                return [];
            }
            const sought = this.part.toLowerCase();
            const begin = [];
            const hold = [];
            for (const name of this.listing.dirs) {
                const at = name.toLowerCase().indexOf(sought);
                if ((at !== -1) && (dot_files.shown || (name.startsWith('.') === false) || sought.startsWith('.'))) {
                    ((at === 0) ? begin : hold).push(name);
                }
            }
            return begin.concat(hold);
        },
        rows_lately: function () {
            return this.given ? this.lately.map(v => ({key: `lately ${v.key}`, kind: 'lately', name: v.path, label: v.label, item: v})) : [];
        },
        rows_folders: function () {
            const out = this.folders.slice(0, SHOWN).map(v => ({key: `dir ${v}`, kind: 'dir', name: v, path: `${folder_text(this.dir_path)}${v}`}));
            const use = {key: 'use', kind: 'use', name: `Use ${this.use_path}`, path: this.use_path};
            if ((this.use_path !== '') && (this.part !== '')) {
                out.push(use);
            }
            if ((this.reading === false) && (this.part === '')) {
                // From one that is not there, or not to be read, home is a way on too
                if (['none', 'file', 'closed'].includes(this.listing.is) && (this.home !== '')) {
                    out.unshift({key: 'home', kind: 'home', name: 'Home folder', path: this.home});
                }
                if (this.up !== '') {
                    out.unshift({key: 'up', kind: 'up', name: `Up to ${this.up}`, path: this.up});
                }
                if (this.use_path !== '') {
                    out.unshift(use);
                }
            }
            return out;
        },
        // The folder whose folders stand beside the one given, as it is read; '' for none to offer
        dir_beside: function () {
            const is_there = this.beside && this.given && (this.reading === false) && (this.listing.is === 'dir');
            return (is_there && (this.up !== '')) ? folder_text(this.up) : '';
        },
        rows_beside: function () {
            const over = this.read[this.dir_beside];
            if ((this.dir_beside === '') || !over || (over.is !== 'dir')) {
                return [];
            }
            const names = over.dirs.filter(v => (dot_files.shown || (v.startsWith('.') === false)) && (`${this.dir_beside}${v}` !== this.dir_path));
            return names.slice(0, SHOWN).map(v => ({key: `beside ${v}`, kind: 'dir', name: v, path: `${this.dir_beside}${v}`}));
        },
        // What the row that ends the picking takes, one that is not there too; '' for none: no such
        // row, or no folder the form could have
        use_path: function () {
            if ((this.use_row === false) || this.reading || (['dir', 'none'].includes(this.listing.is) === false)) {
                return '';
            }
            if (this.part === '') {
                return this.is_taken(this.listing) ? '' : this.dir_path;
            }
            const is_folder = (this.part !== '.') && (this.part !== '..') && (this.listing.files.includes(this.part) === false);
            return is_folder ? `${folder_text(this.dir_path)}${this.part}` : '';
        },
        // The machine's home folder, '' while it is not read
        home: function () {
            const home = [this.read[''], this.read['~/']].find(v => v && (v.is === 'dir'));
            return (home === undefined) ? '' : home.path;
        },
        // What is written from ~/, as the machine's own path; '' where it may stay, and till the
        // machine has said where home is. A folder given so is not touched.
        written_out: function () {
            return (this.full && (this.given === false) && this.text.startsWith('~/') && (this.home !== '')) ? `${folder_text(this.home)}${this.text.slice(2)}` : '';
        },
        // The folder over this one; over one that is not there, the nearest that is, '' while it is
        // looked for. '' at the top too, and on a machine that does not answer.
        up: function () {
            if (this.listing.is === '') {
                return '';
            }
            let out = folder_over(this.dir_path);
            while ((out !== '') && ((this.listing.is === 'none') || (this.listing.is === 'file'))) {
                const over = this.read[folder_text(out)];
                if (!over) {
                    return '';
                }
                if ((over.is !== 'none') && (over.is !== 'file')) {
                    break;
                }
                out = folder_over(out);
            }
            return out;
        },
        rows: function () {
            return this.rows_lately.concat(this.rows_folders, this.rows_beside);
        },
        marked: function () {
            return this.rows.find(v => v.key === this.mark) || null;
        },
        // What the list says where it has no folder to show, or not all of them
        says: function () {
            const none = (this.none_says === '') ? '' : `: ${this.none_says}`;
            if (this.reading) {
                return 'reading…';
            }
            if (this.listing.is === 'none') {
                return `It is not there${none || ' yet'}.`;
            }
            if (this.listing.is === 'file') {
                return 'That is a file, not a folder.';
            }
            if (this.listing.is !== 'dir') {
                return `It cannot be read: ${this.listing.why}.`;
            }
            if (this.folders.length > SHOWN) {
                return `the first ${SHOWN} of ${this.folders.length.toLocaleString('en-US')}: type on to narrow them`;
            }
            if ((this.files_say !== null) && ((this.part === '') || this.is_pattern)) {
                return this.files_say(this.listing.files, this.part);
            }
            if ((this.text !== '') && (this.part === '') && this.is_taken(this.listing)) {
                return 'It is not empty: write the name of a new folder after it.';
            }
            if (this.folders.length === 0) {
                return (this.part === '') ? 'No folder in it.' : (this.listing.files.includes(this.part) ? `${this.part} is a file, not a folder.` : `No folder in it is called ${this.part}${none}.`);
            }
            return '';
        },
        found: function () {
            const path = folder_path(this.text);
            if ((path === '') || this.reading || (this.part === '.') || (this.part === '..')) {
                return {path, is: '', why: ''};
            }

            // The folder itself says it best, once it is read: the one it is in knows its name alone
            const itself = this.is_pattern ? this.listing : this.read[folder_text(path)];
            if (itself) {
                return {path, is: this.is_taken(itself) ? 'not_empty' : itself.is, why: itself.why};
            }
            if (this.listing.is !== 'dir') {
                return {path, is: this.listing.is, why: this.listing.why};
            }
            return {path, is: this.listing.dirs.includes(this.part) ? 'dir' : (this.listing.files.includes(this.part) ? 'file' : 'none'), why: ''};
        },
        settled: function () {
            return this.open ? null : this.found;
        },
    },
    watch: {
        // The form put another folder in, not what was written here
        modelValue: function (path) {
            if (path !== folder_path(this.text)) {
                this.text = folder_text(path, this.files_say !== null);
                this.given = true;
                this.mark = '';
            }
        },
        written_out: function (text) {
            if (text !== '') {
                this.text = text;
                this.$emit('update:modelValue', folder_path(text));
            }
        },
        // Another machine: its folders are its own
        base: function () {
            this.read = {};
            this.mark = '';
            this.folder_read(this.dir);
        },
        dir: function (dir) {
            this.folder_read(dir);
        },
        dir_beside: function (dir) {
            if (dir !== '') {
                this.folder_read(dir);
            }
        },
        settled: {
            handler: function (found) {
                if (found === null) {
                    return;
                }
                this.$emit('found', found);
                if (((found.is === 'dir') || (found.is === 'closed')) && (this.is_pattern === false)) {
                    this.folder_read(folder_text(found.path));
                }
            },
            immediate: true,
        },
        // A name begun marks the first folder it fits, so Enter finishes it; one written whole
        // marks none, and Enter is the form's
        folders: function () {
            this.mark_begun();
        },
    },
    methods: {
        // The keys to the field, and its list open though they were there already
        focus: function () {
            this.$refs.input.focus();
            this.list_open();
        },
        // A long path shows its end, where the folder's own name is
        select: function () {
            this.$refs.input.select();
            this.$refs.input.scrollLeft = this.$refs.input.scrollWidth;
        },
        // Read once for as long as the field stands: it is on the page while one place is picked.
        // One that is not there has those over it read too, up to the first that is, and one that
        // gives no list has the home folder read, as has one written from ~/ to be written out.
        folder_read: async function (dir) {
            const base = this.base;
            if ((base === '') || (dir in this.read)) {
                return;
            }
            this.read[dir] = null;
            if (this.full && dir.startsWith('~/')) {
                this.folder_read('');
            }
            const got = await folder_listed(base, dir);
            if (base !== this.base) {
                return;
            }
            this.read[dir] = got;
            if ((got.is === 'dir') || (got.is === '')) {
                return;
            }
            this.folder_read('');
            const over = folder_over(folder_path(dir));
            if ((got.is !== 'closed') && (over !== '')) {
                this.folder_read(folder_text(over));
            }
        },
        // A folder with something in it, for a form after an empty one
        is_taken: function (listing) {
            return this.empty && (listing.is === 'dir') && (listing.path !== this.own) && ((listing.dirs.length > 0) || (listing.files.length > 0));
        },
        typed: function (event) {
            this.text = event.target.value;
            this.given = false;
            this.text = this.written_out || this.text;
            this.mark_begun();
            this.$emit('update:modelValue', folder_path(this.text));
            this.list_open();
        },
        mark_begun: function () {
            const [first] = this.folders;
            const fits = (this.part !== '') && (first !== undefined) && first.toLowerCase().startsWith(this.part.toLowerCase()) && (this.folders.includes(this.part) === false);
            this.mark = fits ? `dir ${first}` : '';
        },
        // One of the folders is gone into: what is in it is the next to pick from
        take: async function (row) {
            this.mark = '';
            if (row.kind === 'lately') {
                this.list_close();
                this.$emit('lately', row.item);
                return;
            }
            this.text = folder_text(row.path, this.is_pattern);
            this.given = false;
            this.$emit('update:modelValue', folder_path(this.text));
            if (row.kind === 'use') {
                this.list_close();
            }
            await this.$nextTick();
            const {input, list} = this.$refs;
            input.focus();
            input.setSelectionRange(this.text.length, this.text.length);
            input.scrollLeft = input.scrollWidth;

            // Told as a select tells its own: what the form said of the answer before is old
            input.dispatchEvent(new Event('change', {bubbles: true}));
            if (list) {
                list.scrollTop = 0;
            }
        },
        list_open: async function () {
            if (this.open || (this.base === '')) {
                return;
            }
            this.open = true;
            await this.$nextTick();

            // Closed again before it was drawn
            if (!this.$refs.list) {
                return;
            }
            this.$refs.list.showPopover();
            this.refresh_place();
            document.addEventListener('pointerdown', this.press_outside, true);
            window.addEventListener('scroll', this.refresh_place, true);
            window.addEventListener('resize', this.refresh_place);
            window.visualViewport.addEventListener('resize', this.refresh_place);
        },
        list_close: function () {
            if (this.open === false) {
                return;
            }
            this.open = false;
            this.mark = '';
            document.removeEventListener('pointerdown', this.press_outside, true);
            window.removeEventListener('scroll', this.refresh_place, true);
            window.removeEventListener('resize', this.refresh_place);
            window.visualViewport.removeEventListener('resize', this.refresh_place);
        },
        // On a phone a touch outside leaves the keys in the field, so it does not close the list
        press_outside: function (event) {
            if (this.$el.contains(event.target) === false) {
                this.list_close();
            }
        },
        // Under the field and at least as wide, and under what its form has below it, a hint or, on
        // a narrow screen, its buttons: they are read and pressed with the list open. Over the
        // field where there is more room there, a phone's keyboard taken off. While a folder is
        // read the list keeps the height it had.
        refresh_place: function () {
            const {input, list} = this.$refs;
            if (!list) {
                return;
            }
            const at = input.getBoundingClientRect();
            const beside = Array.from(this.$el.parentElement.children).map(v => v.getBoundingClientRect());
            const bottom = Math.max(at.bottom, ...beside.filter(v => v.top >= at.bottom).map(v => v.bottom));
            const view = window.visualViewport;
            const under = view.offsetTop + view.height - bottom - 12;
            const over = at.top - view.offsetTop - 12;
            const is_under = (under >= 260) || (under >= over);
            const room = Math.max(120, Math.min(340, is_under ? under : over));
            list.style.maxHeight = `${room}px`;
            list.style.minHeight = this.reading ? `${Math.min(room, this.height_read)}px` : '';
            list.style.width = `${Math.min(Math.max(at.width, 280), window.innerWidth - 16)}px`;
            list.style.left = `${Math.max(8, Math.min(at.left, window.innerWidth - 8 - list.offsetWidth))}px`;
            list.style.top = `${is_under ? (bottom + 4) : (at.top - 4 - list.offsetHeight)}px`;
            if (this.reading === false) {
                this.height_read = list.offsetHeight;
            }
        },
        key_input: function (event) {
            const step = {ArrowDown: 1, ArrowUp: -1}[event.key];
            if (event.isComposing) {
                return;
            }
            if (step !== undefined) {
                event.preventDefault();
                this.list_open();
                this.mark_step(step);
                return;
            }
            if (event.key === 'Escape') {
                event.stopPropagation();
                if (this.open) {
                    this.list_close();
                    return;
                }
                this.$emit('escape');
                return;
            }
            if (((event.key === 'Enter') || (event.key === 'Tab')) && this.open && (this.marked !== null)) {
                event.preventDefault();
                this.take(this.marked);
                return;
            }
            if (event.key === 'Enter') {
                // Whether the name begun is one of its folders is not known yet
                if (this.open && this.reading && (this.part !== '')) {
                    event.preventDefault();
                    return;
                }
                this.list_close();
                this.$emit('enter');
            }
        },
        mark_step: async function (step) {
            if (this.rows.length === 0) {
                return;
            }
            const at = this.rows.findIndex(v => v.key === this.mark);
            const next = (at === -1) ? ((step === 1) ? 0 : this.rows.length - 1) : (at + step + this.rows.length) % this.rows.length;
            this.mark = this.rows[next].key;
            await this.$nextTick();
            const line = document.getElementById(this.row_id(this.rows[next]));
            if (line !== null) {
                line.scrollIntoView({block: 'nearest'});
            }
        },
        row_id: function (row) {
            return `${this.list_id}-${this.rows.findIndex(v => v.key === row.key)}`;
        },
    },
    created: function () {
        this.height_read = 0;
        this.folder_read(this.dir);
    },
    // The list grew or shrank, or the form around the field did
    updated: function () {
        this.refresh_place();
    },
    beforeUnmount: function () {
        this.list_close();
    },
};

// A folder as it stands in the input, what is in it the next to be written; none is none, and a
// pattern of its files' names, where one is taken, stays the last
function folder_text(path, takes_pattern)
{
    const is_whole = (path === '') || path.endsWith('/') || (takes_pattern && path.slice(path.lastIndexOf('/')).includes('*'));
    return is_whole ? path : `${path}/`;
}

// The path of what is written: / alone is a folder too
function folder_path(text)
{
    return text.trim().replace(/(.)\/+$/, '$1');
}

// The folder a path from the root is in; '' over the root, and for one written from home
function folder_over(path)
{
    return ((path === '/') || (path.startsWith('/') === false)) ? '' : (path.slice(0, path.lastIndexOf('/')) || '/');
}

// One folder of the machine whose Files answer at `base`, its home folder for '':
// {path, is, why, dirs, files}, is and why as the field says them, dirs and files the names in it
async function folder_listed(base, dir)
{
    const path = folder_path(dir);
    const refused = {path, is: '', why: 'serviceman is not answering', dirs: [], files: []};
    try {
        const answer = await fetch(`${base}?path=${encodeURIComponent(path)}`, {cache: 'no-store'});
        const loaded = await answer.json();
        if (answer.ok) {
            const dirs = loaded.items.filter(v => v.kind === 'dir').map(v => v.name).sort((a, b) => a.localeCompare(b, undefined, {numeric: true}));
            const files = loaded.items.filter(v => v.kind !== 'dir').map(v => v.name);
            return Object.freeze({path: folder_path(loaded.path), is: 'dir', why: '', dirs, files});
        }
        if (RE_AWAY.test(loaded.error)) {
            return Object.freeze(Object.assign(refused, {why: 'the machine is not connected'}));
        }
        if (RE_NOT_THERE.test(loaded.error)) {
            return Object.freeze(Object.assign(refused, {is: 'none', why: ''}));
        }
        if (RE_IS_FILE.test(loaded.error)) {
            return Object.freeze(Object.assign(refused, {is: 'file', why: ''}));
        }
        const [, disk_said] = RE_DISK_SAID.exec(loaded.error) || ['', ''];
        return Object.freeze(Object.assign(refused, {is: (disk_said === '') ? '' : 'closed', why: disk_said || loaded.error}));
    }
    catch {
        return Object.freeze(refused);
    }
}

export default folder_field;
