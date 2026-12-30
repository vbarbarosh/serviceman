import bar_item from './bar_item.js';
import browsed_engines from './browsed_engines.js';
import data_browser from 'data_browser/data_browser.js';
import database_rows from './database_rows.js';
import database_state from './database_state.js';

// How often the server is read again, for its machine going away and coming back
const VIEW_EVERY_MS = 10000;

// One database's data, browsed: how it stands and what it is in the bar on top, then the Data
// browser module on it, whose API is /api/v1/databases/<server>/<database>/browse. What it reads
// and changes is asked as the database's own user, the bar says which. The collection open, and a
// document of it on its own page, are kept in the address, so a reload or a link opens them again.
//
// Props
//     place   {page: 'browse', server, database, collection}
//     state   the status, unused yet: the pages under Databases are given it
//
// Emits: place(place), another collection
const database_browse = {
    template: `
<div class="db-browse">
    <bar-item v-if="(server !== null)" :name="place.database" :state="pill" :says="says"/>
    <article v-if="(refusal !== '')"><div class="card card-body muted" role="status">{{ refusal }}</div></article>
    <data-browser v-else-if="(server !== null)" :base="base" :offline="offline" :collection="(place.collection || '')" :engine="server.engine" @collection="collection_keep"/>
</div>
`,
    components: {'bar-item': bar_item, 'data-browser': data_browser},
    emits: ['place'],
    props: {
        place: {type: Object, required: true},
        state: {type: Object, default: null},
    },
    data: function () {
        // view: GET /api/v1/databases as last read, null before; the module waits for it, so
        // nothing is asked of a machine already known to be away
        return {view: null, timer: null};
    },
    computed: {
        base: function () {
            return `/api/v1/databases/${encodeURIComponent(this.place.server)}/${encodeURIComponent(this.place.database)}/browse`;
        },
        server: function () {
            return (this.view === null) ? null : (this.view.servers.find(v => v.name === this.place.server) || null);
        },
        engine_text: function () {
            return database_rows.engine_text(this.server, this.view.engines);
        },
        pill: function () {
            const said = database_state(this.server);
            return {tone: {running: 'run', failed: 'bad', starting: 'busy', stopping: 'busy'}[said.dot] || 'idle', text: said.word};
        },
        // What it is, where, and whom it is read as
        says: function () {
            const database = this.server.databases.find(v => v.name === this.place.database);
            const user = ((database === undefined) || (typeof database.user !== 'string')) ? '' : `, as ${database.user}, its own user`;
            return `${this.engine_text} in ${this.server.name} on ${this.server.title}${user}`;
        },
        offline: function () {
            return (this.server !== null) && ((this.server.online === false) || (this.server.phase !== 'up'));
        },
        // Why its data is not read here: an engine the page does not read
        refusal: function () {
            if ((this.server === null) || browsed_engines.includes(this.server.engine)) {
                return '';
            }
            return `${this.engine_text}'s data is not browsed here: a MongoDB's, a PostgreSQL's and a MySQL's are.`;
        },
    },
    mounted: function () {
        this.view_tick();
        this.timer = setInterval(this.view_tick, VIEW_EVERY_MS);
    },
    beforeUnmount: function () {
        clearInterval(this.timer);
    },
    methods: {
        view_tick: async function () {
            const answer = await fetch('/api/v1/databases?live=0', {cache: 'no-store'}).then(v => v.json()).catch(() => null);
            if ((answer !== null) && Array.isArray(answer.servers)) {
                this.view = answer;
            }
        },
        collection_keep: function (name) {
            if (name !== (this.place.collection || '')) {
                this.$emit('place', Object.assign({}, this.place, {collection: name}));
            }
        },
    },
};

export default database_browse;
