import bar_item from './bar_item.js';
import data_browser from 'data_browser/data_browser.js';
import format_bytes from './format_bytes.js';
import format_ms_ago from './format_ms_ago.js';

// One SQLite file of a machine, browsed: the Data browser module on it, as a database's page has
// it, the bar on top saying of the file its path and its size. Its machine's agent reads it, read
// only; the module's API is <api>/<file>/browse, the path one word of it.
// The table open, and a row of it on its own page, are kept in the address, so a reload or a link
// opens them again. module-host shows it too, on a file of its own computer.
//
// Props
//     place   {page: 'file', remote, path, collection}: the machine's name, the file's path
//     view    the machine as the status has it, {name, title, phase}; null while not known
//     api     where the host mounts files' data: serviceman's /api/v1/remotes/<name>/sqlite
//
// Emits: place(place), another table
const sqlite_browse = {
    template: `
<div class="db-browse">
    <bar-item :name="name" :state="(offline ? {tone: 'idle', text: 'offline'} : null)" :says="says"/>
    <article v-if="(refusal !== '')"><div class="card card-body" role="status"><span class="bad sqb-refusal">{{ refusal }}</span></div></article>
    <data-browser v-else-if="(read || offline)" :base="base" :offline="offline" :collection="(place.collection || '')" engine="sqlite" @collection="collection_keep"/>
</div>
`,
    components: {'bar-item': bar_item, 'data-browser': data_browser},
    emits: ['place'],
    props: {
        place: {type: Object, required: true},
        view: {type: Object, default: null},
        api: {type: String, default: ''},
    },
    data: function () {
        // about: GET <base> as last read, {size, mtime_ms, …}, null before; refusal: why the
        // file is not read at all, as that read said it; read: it was asked, and the module
        // waits for it, so a file that is none is never asked for its tables
        return {about: null, refusal: '', read: false};
    },
    computed: {
        base: function () {
            const api = (this.api === '') ? `/api/v1/remotes/${encodeURIComponent(this.place.remote)}/sqlite` : this.api;
            return `${api}/${encodeURIComponent(this.place.path)}/browse`;
        },
        name: function () {
            return this.place.path.slice(this.place.path.lastIndexOf('/') + 1) || this.place.path;
        },
        // Its path, and once it is read how big it is and when it changed
        says: function () {
            return (this.about === null) ? this.place.path : `${this.place.path} · SQLite, ${this.size_text}, read only`;
        },
        offline: function () {
            return (this.view !== null) && (this.view.phase !== 'online');
        },
        size_text: function () {
            const changed = (this.about.mtime_ms === null) ? '' : `, changed ${format_ms_ago(Date.now() - this.about.mtime_ms)}`;
            return `${format_bytes(this.about.size)}${changed}`;
        },
    },
    watch: {
        base: function () {
            this.refresh();
        },
        offline: function (now) {
            if (now === false) {
                this.refresh();
            }
        },
    },
    mounted: function () {
        this.refresh();
    },
    methods: {
        // The file as its machine says it now: there, and how big, or why it is not read
        refresh: async function () {
            if (this.offline) {
                return;
            }
            try {
                const answer = await fetch(this.base, {cache: 'no-store'});
                const body = await answer.json();
                // A file locked for a moment is no refusal: the module says it, and reads again
                if ((answer.ok === false) && (answer.status !== 409)) {
                    this.about = null;
                    this.refusal = body.error || `serviceman answered ${answer.status}`;
                    return;
                }
                this.about = answer.ok ? body : null;
                this.refusal = '';
            }
            catch {
                // Read again when its machine is back, or the page is opened again; the module
                // says what it meets meanwhile
            }
            finally {
                this.read = true;
            }
        },
        collection_keep: function (name) {
            if (name !== (this.place.collection || '')) {
                this.$emit('place', Object.assign({}, this.place, {collection: name}));
            }
        },
    },
};

export default sqlite_browse;
