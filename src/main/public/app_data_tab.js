import CATEGORIES from './categories.js';
import app_data_acts from './app_data_acts.js';
import app_data_env_free from './app_data_env_free.js';
import app_data_value from './app_data_value.js';
import app_kind_of from './app_kind_of.js';
import config_entry from './config_entry.js';
import control_call from './control_call.js';
import database_env_given from './database_env_given.js';
import folder_field from './folder_field.js';
import folder_found_said from './folder_found_said.js';
import remote_fs_base from './remote_fs_base.js';
import storage_get from './storage_get.js';
import storage_set from './storage_set.js';
import to_clipboard from './to_clipboard.js';

// What each kind of row is called on its card
const KIND_WORDS = {database: 'Database', folder: 'Folder', rest: 'REST'};

// What each thing it can be given is drawn with
const ICONS = {
    database: CATEGORIES.find(v => v.key === 'databases').icon,
    folder: '<path d="M3 6.5A1.5 1.5 0 0 1 4.5 5H9l2 2h8.5A1.5 1.5 0 0 1 21 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5z"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    rest: '<path d="M8 6l-5 6 5 6M16 6l5 6-5 6"/>',
    users: '<circle cx="9" cy="8" r="3.5"/><path d="M3 20c0-3.5 2.7-6 6-6s6 2.5 6 6M16 5a3.5 3.5 0 0 1 0 6.5M18 14.5c1.8.8 3 2.6 3 5.5"/>',
};

// The kinds of app serviceman starts itself, and so puts the variables in the env of
const KINDS_STARTED = ['app folder', 'docker image', 'program'];

// What every database URL shows of its password: the page never has it
const DOTS = '•'.repeat(8);
// A variable's _URL, with the number a second one of its name has; and the names a pick is
// given until one is typed, by the kind of server it picks
const RE_URL_ENV = /_URL(_\d+)?$/;
const RE_ENV_GIVEN = /^(DATABASE|COUCHDB|MONGODB)_URL(_\d+)?$/;

// Each engine as its URL says it and its servers are named: its scheme and its port inside
const ENGINES = {
    mysql: {label: 'MySQL', scheme: 'mysql', port: 3306},
    postgresql: {label: 'PostgreSQL', scheme: 'postgresql', port: 5432},
    couchdb: {label: 'CouchDB', scheme: 'http', port: 5984},
    mongodb: {label: 'MongoDB', scheme: 'mongodb', port: 27017},
};

// A service's Data tab (/services/<name>/data): what the app is given, a row each, every
// row filling one variable of its env; with nothing yet, a tile for each thing it can be given.
// A database and a folder are real, kept in the app's config and handed to it at every start: a
// database of the Databases page, picked from a list, as its own user's URL, which this page
// never sees whole; a folder kept for it on its machine or one of that machine, as its path
// (FILES_DIR), mounted at /data/files in a container. REST (REST_URL) is a
// sketch for now, kept in this browser under the app's name. A store for each user is real too: a
// CouchDB of the Databases page, at /_couch on the app's own address, a database of their own for
// each user its wall signs in, which the agent at that CouchDB's machine's door answers; it is
// kept in the app's config as `store`. A new row opens under the others with Add and Cancel, and
// nothing is written before its Add; one that is there is kept as it is changed, and goes at once,
// with Undo in its place. A page, which has no program to read a variable, takes REST and a store,
// at its own address.
const app_data_tab = {
    template: `
<section class="card app-data" :aria-label="('What ' + app.name + ' is given')">
    <div class="card-head app-data-head">
        <h2>Data <span class="muted">{{ count }}</span></h2>
        <span v-if="(count > 0)" class="app-data-adds">
            <button v-for="item of adds" :key="item.key" type="button" class="link dt-head-act" :disabled="(item.off || saving)" :title="(item.off ? item.why : item.says)" @click="click_add(item.key)"><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>{{ item.name }}</button>
        </span>
    </div>
    <p v-if="(error !== '')" class="app-data-line"><span class="bad">{{ error }}</span></p>
    <p v-if="(servers_trouble !== '')" class="app-data-line"><span class="bad">{{ servers_trouble }}</span> · <button type="button" class="link" @click="servers_read">Try again</button></p>
    <p v-if="(removed !== null)" class="app-data-line">Removed {{ removed_title }} · <button type="button" class="link" :disabled="saving" @click="click_undo">Undo</button></p>
    <!-- With nothing yet: what it can be given, a tile each, and why not where it cannot -->
    <div v-if="(lists.length === 0)" class="app-data-none">
        <p class="muted">{{ (runs ? ('Nothing yet. What ' + app.name + ' is given here fills one variable of it each.') : 'Nothing yet.') }}</p>
        <div class="kind-tiles app-data-tiles">
            <button v-for="item of adds" :key="item.key" type="button" class="kind-tile" :disabled="(item.off || saving)" @click="click_add(item.key)">
                <span class="kt-icon"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" v-html="item.icon"/></span>
                <b>{{ item.name }}</b>
                <span class="muted">{{ (item.off ? item.why : item.says) }}</span>
            </button>
        </div>
    </div>
    <ul v-for="list of lists" :key="list.key" class="app-data-list" @input="refused_drop" @change="refused_drop" @keydown="press_key(list, $event)">
        <li v-for="(pick, index) of list.picks" :key="('pick-' + index)" class="app-data-item">
            <span class="app-data-kind">Database</span>
            <div class="app-data-what">
                <select :value="key_of(pick)" :disabled="saving" aria-label="Which database" @change="change_pick(pick, $event.target.value)">
                    <option v-if="(option_of(pick) === null)" :value="key_of(pick)">{{ pick.database }} on {{ pick.server }}, not there now</option>
                    <optgroup v-for="group of groups" :key="group.server" :label="group.label">
                        <option v-for="option of group.options" :key="option.key" :value="option.key" :disabled="option.disabled">{{ option.label }}</option>
                    </optgroup>
                </select>
            </div>
            <div class="app-data-var">
                <input :value="pick.env" class="app-data-env" :class="{wrong: (env_taken(pick.env, pick) || (pick.env === ''))}" :disabled="saving" spellcheck="false" autocomplete="off" aria-label="The variable it fills" @input="input_env_row(pick, $event)" @change="change_env(pick, $event.target.value)">
                <code class="app-data-value"><span class="muted">=&nbsp;</span>{{ url_of(pick) }}</code>
            </div>
            <app-data-acts v-if="(list.key === 'adding')" :why="adding_problem" :saving="saving" @add="adding_save" @cancel="adding_cancel"/>
            <button v-else type="button" class="link app-data-remove" :disabled="saving" :title="('Remove ' + pick.database + '; Undo brings it back')" @click="click_remove_pick(index)">Remove</button>
            <p class="app-data-says" :class="(pick_problem(pick) === '') ? 'muted' : 'bad'">{{ pick_says(pick) }}</p>
        </li>
        <li v-if="(list.store !== null)" key="store" class="app-data-item">
            <span class="app-data-kind">Store</span>
            <div class="app-data-what">
                <select :value="list.store.server" :disabled="saving" aria-label="Which CouchDB" @change="change_store(list.store, $event.target.value)">
                    <option v-if="(couch_of(list.store.server) === null)" :value="list.store.server">each user · {{ list.store.server }}, not there now</option>
                    <option v-for="server of couches" :key="server.name" :value="server.name">each user · {{ server.name }} on {{ server.title }}</option>
                </select>
            </div>
            <div class="app-data-var">
                <code class="app-data-value">{{ host }}/_couch</code>
            </div>
            <app-data-acts v-if="(list.key === 'adding')" :why="adding_problem" :saving="saving" @add="adding_save" @cancel="adding_cancel"/>
            <button v-else type="button" class="link app-data-remove" :disabled="saving" title="Remove the store; Undo brings it back" @click="click_remove_store">Remove</button>
            <p class="app-data-says" :class="(store_problem === '') ? 'muted' : 'bad'">{{ store_says }}</p>
        </li>
        <li v-for="(folder, index) of list.folders" :key="('folder-' + index)" class="app-data-item">
            <span class="app-data-kind">Folder</span>
            <div class="app-data-what">
                <select :value="((folder.path === null) ? 'kept' : 'machine')" :disabled="saving" aria-label="Which folder" @change="change_from(folder, $event.target.value)">
                    <option value="kept">a folder kept for it</option>
                    <option value="machine">a folder of its machine</option>
                </select>
                <folder-field v-if="(folder.path !== null)" v-model="folder.path" :base="files_base" :where="(machine || '')" none_says="it will be made" use_row full placeholder="/srv/photos" :disabled="saving" aria-label="The folder on its machine" @found="path_found(folder, $event)" @escape="press_escape(folder)"/>
            </div>
            <div class="app-data-var">
                <input :value="folder.env" class="app-data-env" :class="{wrong: (env_taken(folder.env, folder) || (folder.env === ''))}" :disabled="saving" spellcheck="false" autocomplete="off" aria-label="The variable it fills" @input="input_env_row(folder, $event)" @change="change_env(folder, $event.target.value)">
                <code class="app-data-value"><span class="muted">=&nbsp;</span>{{ folder_value(folder, index) }}</code>
            </div>
            <app-data-acts v-if="(list.key === 'adding')" :why="adding_problem" :saving="saving" @add="adding_save" @cancel="adding_cancel"/>
            <button v-else type="button" class="link app-data-remove" :disabled="saving" title="Remove the folder; Undo brings it back" @click="click_remove_folder(index)">Remove</button>
            <p class="app-data-says" :class="folder_says(folder).tone">{{ folder_says(folder).text }}</p>
        </li>
        <li v-for="(item, index) of list.items" :key="item.id" class="app-data-item">
            <span class="app-data-kind">{{ KIND_WORDS[item.kind] }}</span>
            <div class="app-data-what">
                <select v-model="item.keep" aria-label="Where its documents are kept" @change="row_save(item)">
                    <option value="serviceman">documents kept by serviceman</option>
                </select>
                <span class="pill" title="Kept in this browser; nothing is made behind it yet">sketch</span>
            </div>
            <div class="app-data-var">
                <input v-if="runs" :value="item.env" class="app-data-env" :class="{wrong: (env_taken(item.env, item) || (item.env === ''))}" spellcheck="false" autocomplete="off" aria-label="The variable it fills" @input="input_env_item(item, $event)" @change="row_save(item)">
                <code class="app-data-value"><span v-if="runs" class="muted">=&nbsp;</span>{{ value_of(item) }}</code>
                <button type="button" class="link" @click="click_copy(item)">{{ ((copied === item.id) ? 'Copied' : 'Copy') }}</button>
            </div>
            <app-data-acts v-if="(list.key === 'adding')" :why="adding_problem" :saving="saving" @add="adding_save" @cancel="adding_cancel"/>
            <button v-else type="button" class="link app-data-remove" :title="('Remove ' + title_of(item) + '; Undo brings it back')" @click="click_remove(index)">Remove</button>
            <p v-if="(says_of(item) !== '')" class="app-data-says bad">{{ says_of(item) }}</p>
        </li>
    </ul>
    <div class="dt-foot">{{ how }}</div>
</section>
`,
    components: {'app-data-acts': app_data_acts, 'folder-field': folder_field},
    props: {
        app: {type: Object, required: true},
        // Where it opens, crm.localhost: what REST_URL is made of
        host: {type: String, required: true},
    },
    emits: ['new_database', 'saved'],
    data: function () {
        // picks and folders: its databases and its folders as its config has them, a folder with
        // its path as last written there, `kept`, and what is at it, `found`, once its field has
        // looked; store: its store for each user, {server}, or null; servers: the Databases
        // page's, read when the tab opens; removed: the row Remove took and where it was, for
        // Undo; items: the sketch's rows, this browser's; adding: the row that waits for its Add,
        // or null: key, the button it came of, as `adds` has it; row, as its own list would have
        // it; refused, what serviceman said when it did not take it
        const picks = (this.app.databases === undefined) ? [] : this.app.databases.map(v => Object.assign({}, v));
        const folders = (this.app.folders === undefined) ? [] : this.app.folders.map(v => Object.assign({kept: v.path, found: null}, v));
        const store = ((this.app.store === undefined) || (this.app.store === null)) ? null : {server: this.app.store.server};
        return {KIND_WORDS, picks, folders, store, servers: null, servers_trouble: '', items: items_read(this.app.name), removed: null, adding: null, saving: false, error: '', copied: ''};
    },
    computed: {
        kind: function () {
            return app_kind_of(this.app);
        },
        // It has a program to read a variable: every kind but a page
        runs: function () {
            return (this.kind !== 'page');
        },
        count: function () {
            return this.picks.length + this.folders.length + this.items.length + ((this.store === null) ? 0 : 1);
        },
        // Its rows, a list of those it has and under it one of the row being added; none of either,
        // and the tiles stand there
        lists: function () {
            const out = [];
            if (this.count > 0) {
                out.push({key: 'given', picks: this.picks, store: this.store, folders: this.folders, items: this.items});
            }
            if (this.adding !== null) {
                const {key, row} = this.adding;
                out.push({key: 'adding', picks: (key === 'database') ? [row] : [], store: (key === 'store') ? row : null, folders: (key === 'folder') ? [row] : [], items: (key === 'rest') ? [row] : []});
            }
            return out;
        },
        // What it can be given: a tile each while it has nothing, a button each at the head after;
        // says what it is, or why it cannot be had where it is off. One row is added at a time; a
        // new database is asked on a page of its own
        adds: function () {
            const machine = this.machine || 'its machine';
            const out = [
                {key: 'database', name: 'Database', icon: ICONS.database, off: (this.pick_free === null), says: 'one of the Databases page, handed to it at every start', why: this.pick_title},
                {key: 'new_database', name: 'New database…', icon: ICONS.plus, off: (this.takes_databases === false) || (this.machine === null), says: `made on ${machine} and given to it`, why: this.takes_databases ? 'it has no machine yet to make one on' : this.database_none},
                {key: 'folder', name: 'Folder', icon: ICONS.folder, off: (this.started === false), says: 'kept for it, or one of its machine, at every start', why: this.folder_none},
                {key: 'store', name: 'Store for each user', icon: ICONS.users, off: (this.store !== null) || (this.store_free === null), says: 'a database of their own for each user its wall signs in', why: this.store_title},
                {key: 'rest', name: 'REST', icon: ICONS.rest, off: this.has_rest, says: 'documents over http; a sketch for now, kept in this browser', why: 'It has REST already'},
            ];
            for (const item of out) {
                if ((this.adding !== null) && (item.key !== 'new_database')) {
                    item.off = true;
                    item.why = 'One at a time: Add or Cancel the open row first';
                }
            }
            return out;
        },
        // Why the row being added cannot be kept as it stands, or '': its Add is off, and says it
        adding_problem: function () {
            if (this.adding === null) {
                return '';
            }
            const {key, row} = this.adding;
            if (this.runs && (row.env === '')) {
                return 'a variable needs a name';
            }
            if (this.runs && this.env_taken(row.env, row)) {
                return `another row fills ${row.env} already`;
            }
            return (key === 'folder') ? this.path_problem(row) : '';
        },
        started: function () {
            return KINDS_STARTED.includes(this.kind);
        },
        // It is handed a database: an app serviceman starts, and a compose folder, whose start
        // writes the database into its env (docker_folder_databases_put)
        takes_databases: function () {
            return this.started || (this.kind === 'compose folder');
        },
        // Why it is handed no database, and no folder: serviceman does not start it; a compose
        // folder's compose.yaml gives it its volumes
        database_none: function () {
            return 'serviceman does not start it, so it hands it no database';
        },
        folder_none: function () {
            return (this.kind === 'compose folder') ? 'its compose.yaml gives it its volumes: a folder goes in there' : 'serviceman does not start it, so it hands it no folder';
        },
        files_base: function () {
            return remote_fs_base(this.machine || '');
        },
        // The machine it runs on, where it reaches a database
        machine: function () {
            return ((this.app.remotes === undefined) || (this.app.remotes.length === 0)) ? null : this.app.remotes[0];
        },
        // Adminer's own image, which opens on DATABASE_URL logged in (adminer_login_put)
        adminer: function () {
            return (typeof this.app.image === 'string') && /^(.*\/)?adminer(:[^/]*)?$/.test(this.app.image);
        },
        has_rest: function () {
            return this.items.some(v => v.kind === 'rest');
        },
        // The databases offered, by server: those with a user serviceman made, on its own
        // machine, or on another whose port is brought to its machine, for a program there (a
        // container has a 127.0.0.1 of its own, which the forward does not listen on); the
        // others are shown, and say why they cannot be picked. `forward`: the one it is reached
        // through, or null on its own machine; `reach`: brought there, out of a container's reach
        groups: function () {
            const out = [];
            for (const server of ((this.servers === null) ? [] : this.servers)) {
                const forward = (server.remote === this.machine) ? null : forward_at(server, this.machine);
                const reach = (forward !== null) && (this.app.runs_in !== 'machine');
                let away = '';
                if ((server.remote !== this.machine) && (forward === null)) {
                    away = `, on ${server.title}, not brought here`;
                }
                else if (reach) {
                    away = `, on ${server.title}, out of a container's reach`;
                }
                else if ((forward !== null) && forward.off) {
                    away = `, on ${server.title}, its forward set aside`;
                }
                const options = server.databases.map(function (database) {
                    const why = (away !== '') ? away : ((database.user === null) ? ', made outside serviceman' : '');
                    const through = ((why === '') && (forward !== null)) ? `, from ${server.title}` : '';
                    return {key: `${server.name}/${database.name}`, label: `${database.name} · ${server.name}${why}${through}`, disabled: (why !== '') || (server.phase !== 'up'), server, database, forward, reach};
                });
                if (options.length > 0) {
                    out.push({server: server.name, label: `${server.name} · ${engine_of(server).label} ${server.version} on ${server.title}`, options});
                }
            }
            return out;
        },
        // The first database it can pick and has not, or null when there is none
        pick_free: function () {
            if (this.takes_databases === false) {
                return null;
            }
            const taken = this.picks.map(v => this.key_of(v));
            const all = this.groups.flatMap(v => v.options);
            return all.find(v => (v.disabled === false) && (taken.includes(v.key) === false)) || null;
        },
        pick_title: function () {
            if (this.takes_databases === false) {
                return this.database_none;
            }
            if (this.servers === null) {
                return this.servers_trouble || 'reading the databases…';
            }
            // One brought to its machine that a container there does not reach is said by name
            const reach = this.groups.flatMap(v => v.options).find(v => v.reach && (this.picks.some(vv => this.key_of(vv) === v.key) === false));
            if ((this.pick_free === null) && (reach !== undefined)) {
                return `${reach.database.name} on ${reach.server.name} is brought to ${this.machine}'s 127.0.0.1, which a container does not reach: a program or an app folder there picks it`;
            }
            if ((this.pick_free === null) && this.groups.some(v => v.options.some(vv => vv.disabled === false))) {
                return 'It has every database it reaches already: New database brings another up';
            }
            if (this.pick_free === null) {
                return `No database on ${this.machine || 'its machine'}, or brought to it, to pick: New database brings one up`;
            }
            return 'A database of the Databases page, handed to it at every start';
        },
        // The CouchDBs of the Databases page: a store for each user is one of them
        couches: function () {
            return ((this.servers === null) ? [] : this.servers).filter(v => v.engine === 'couchdb');
        },
        // The first CouchDB that is up, for + Store for each user; null with no wall to say who
        // the user is, or none up
        store_free: function () {
            if ((this.app.auth === null) || (this.app.auth === undefined)) {
                return null;
            }
            return this.couches.find(v => v.phase === 'up') || null;
        },
        store_title: function () {
            if (this.store !== null) {
                return 'It has a store for each user already';
            }
            if ((this.app.auth === null) || (this.app.auth === undefined)) {
                return 'A store for each user needs a wall in front of the app, to say who the user is: give it one in its Settings';
            }
            if (this.servers === null) {
                return this.servers_trouble || 'reading the databases…';
            }
            if (this.store_free === null) {
                return 'No CouchDB is up: New database brings one up';
            }
            return 'A database of their own for each user its wall signs in, at /_couch on its own address';
        },
        // The store its row speaks of: the one it has, or the one being added; never both
        // (click_undo)
        store_row: function () {
            return ((this.adding !== null) && (this.adding.key === 'store')) ? this.adding.row : this.store;
        },
        // What stands in the store's way now, or ''
        store_problem: function () {
            if (this.store_row === null) {
                return '';
            }
            const said = this.adding_says(this.store_row);
            if (said !== '') {
                return said;
            }
            const server = this.couch_of(this.store_row.server);
            if ((this.app.auth === null) || (this.app.auth === undefined)) {
                return 'No wall in front of it to say who the user is: give it one in its Settings';
            }
            if ((server === null) && (this.servers !== null)) {
                return `${this.store_row.server} is not on Databases now`;
            }
            if ((server !== null) && (server.phase !== 'up')) {
                return `${this.store_row.server} is not up: see Databases`;
            }
            return '';
        },
        store_says: function () {
            if (this.store_problem !== '') {
                return this.store_problem;
            }
            const server = this.couch_of(this.store_row.server);
            const where = (server === null) ? 'its machine' : server.title;
            return `A database of their own for each user ${this.app.auth} signs in. The agent of ${where} answers it at its door, for a name of this app that comes in there.`;
        },
        // What becomes of every value, said once over the rows
        how: function () {
            if (this.runs === false) {
                return 'A page has no program to read a variable: it keeps its data through REST, at its own address.';
            }
            if (this.started) {
                return 'A database and a folder are handed to it at its next start, as their variables say. REST is a sketch for now, kept in this browser.';
            }
            if (this.kind === 'compose folder') {
                return 'A database is written into its env, and it joins the databases\' network, at every start; picked while it runs, it starts again. A folder goes into its compose.yaml, as a volume.';
            }
            return 'serviceman does not start it: it hands it no database and no folder.';
        },
        removed_title: function () {
            if (this.removed.kind === 'store') {
                return 'the store for each user';
            }
            if (this.removed.kind === 'pick') {
                return this.removed.row.database;
            }
            return (this.removed.kind === 'folder') ? 'the folder' : this.title_of(this.removed.row);
        },
    },
    mounted: function () {
        this.servers_read();
    },
    methods: {
        servers_read: async function () {
            this.servers_trouble = '';
            try {
                this.servers = (await control_call('/api/v1/databases', 'GET')).servers;
            }
            catch (error) {
                this.servers_trouble = `The databases could not be read: ${error.message}`;
            }
        },
        click_add: function (key) {
            if (key === 'new_database') {
                this.$emit('new_database', {given: [this.app.name], remote: this.machine});
                return;
            }
            ({database: this.click_database, folder: this.click_folder, store: this.click_store, rest: this.click_rest})[key]();
        },
        click_database: function () {
            const free = this.pick_free;
            const env = app_data_env_free(this.picks.concat(this.folders, this.items).map(v => v.env), database_env_given(free.server.engine));
            this.adding_open('database', {server: free.server.name, database: free.database.name, env});
        },
        // A folder kept for it, the first; one of its machine once its path is typed
        click_folder: function () {
            const env = app_data_env_free(this.picks.concat(this.folders, this.items).map(v => v.env), 'FILES_DIR');
            this.adding_open('folder', {path: null, env, kept: null, found: null});
        },
        // Kept for it at once; one of its machine waits for its path
        change_from: function (folder, from) {
            folder.path = (from === 'kept') ? null : '';
            if (folder.path === null) {
                this.row_save(folder);
            }
        },
        // Told once the path is no longer being written: another one is kept then
        path_found: function (folder, found) {
            folder.found = found;
            if ((folder.path !== folder.kept) && (this.folder_problem(folder) === '')) {
                this.row_save(folder);
            }
        },
        click_remove_folder: function (index) {
            this.removed = {kind: 'folder', row: this.folders[index], index};
            this.folders.splice(index, 1);
            this.picks_save();
        },
        click_store: function () {
            this.adding_open('store', {server: this.store_free.name});
        },
        change_store: function (store, name) {
            store.server = name;
            this.row_save(store);
        },
        click_remove_store: function () {
            this.removed = {kind: 'store', row: this.store, index: 0};
            this.store = null;
            this.picks_save();
        },
        couch_of: function (name) {
            return this.couches.find(v => v.name === name) || null;
        },
        click_rest: function () {
            this.add({kind: 'rest', keep: 'serviceman', env: 'REST_URL'});
        },
        // A name it was given and not typed follows the kind of server picked: COUCHDB_URL for
        // a CouchDB, MONGODB_URL for a MongoDB, DATABASE_URL for the others
        change_pick: function (pick, key) {
            const at = key.indexOf('/');
            pick.server = key.slice(0, at);
            pick.database = key.slice(at + 1);
            const option = this.option_of(pick);
            if ((option !== null) && RE_ENV_GIVEN.test(pick.env) && (pick.env.startsWith(database_env_given(option.server.engine).replace(/_URL$/, '')) === false)) {
                pick.env = app_data_env_free(this.picks.concat(this.folders, this.items).filter(v => v !== pick).map(v => v.env), database_env_given(option.server.engine));
            }
            this.row_save(pick);
        },
        // A variable's name as an env takes it: letters, digits and _, upper case
        input_env: function (event) {
            event.target.value = event.target.value.toUpperCase().replace(/[^A-Z0-9_]/g, '');
        },
        // The row being added has its name as it is typed, for its Add to go by; one that is
        // there keeps the name it had until another is written (change_env)
        input_env_row: function (row, event) {
            this.input_env(event);
            if (this.is_adding(row)) {
                row.env = event.target.value;
            }
        },
        input_env_item: function (item, event) {
            this.input_env(event);
            item.env = event.target.value;
        },
        // Kept once it is a name no other row fills; otherwise said, and kept as it was
        change_env: function (pick, value) {
            if (this.is_adding(pick)) {
                return;
            }
            if ((value === '') || this.env_taken(value, pick)) {
                this.error = (value === '') ? 'A variable needs a name.' : `Another row fills ${value} already.`;
                return;
            }
            pick.env = value;
            this.picks_save();
        },
        click_remove_pick: function (index) {
            this.removed = {kind: 'pick', row: this.picks[index], index};
            this.picks.splice(index, 1);
            this.picks_save();
        },
        click_remove: function (index) {
            this.removed = {kind: 'item', row: this.items[index], index};
            this.items.splice(index, 1);
            this.keep();
        },
        click_undo: function () {
            // One of a kind, brought back, takes the place of the one being added
            const key = {store: 'store', item: 'rest'}[this.removed.kind];
            if ((this.adding !== null) && (this.adding.key === key)) {
                this.adding = null;
            }
            if (this.removed.kind === 'store') {
                this.store = this.removed.row;
                this.removed = null;
                this.picks_save();
                return;
            }
            const list = {pick: this.picks, folder: this.folders, item: this.items}[this.removed.kind];
            list.splice(Math.min(this.removed.index, list.length), 0, this.removed.row);
            const kind = this.removed.kind;
            this.removed = null;
            if (kind === 'item') {
                this.keep();
            }
            else {
                this.picks_save();
            }
        },
        adding_open: function (key, row) {
            this.adding = {key, row, refused: ''};
        },
        adding_cancel: function () {
            if (this.saving === false) {
                this.adding = null;
            }
        },
        // Written with the rows that are there, and one of them once it is kept; refused, it stays
        // open as it was typed and says why
        adding_save: async function () {
            // Enter in a path's field closes its list, and what is at the path is told a tick later
            await this.$nextTick();
            if ((this.adding === null) || (this.adding_problem !== '') || this.saving) {
                return;
            }
            const {key, row} = this.adding;
            if (key === 'rest') {
                this.items.push(row);
                this.keep();
                this.adding = null;
                this.removed = null;
                return;
            }
            const picks = (key === 'database') ? this.picks.concat([row]) : this.picks;
            const folders = (key === 'folder') ? this.folders.concat([row]) : this.folders;
            const store = (key === 'store') ? row : this.store;
            this.adding.refused = '';
            this.adding.refused = await this.given_write(picks, folders, store);
            if (this.adding.refused === '') {
                Object.assign(this, {picks, folders, store, adding: null, removed: null, error: ''});
            }
        },
        // What is said of the row being added before all else: why it cannot be kept as it stands,
        // or why serviceman refused it; '' for nothing, and for every other row
        adding_says: function (row) {
            return this.is_adding(row) ? (this.adding_problem || this.adding.refused) : '';
        },
        is_adding: function (row) {
            return (this.adding !== null) && (this.adding.row === row);
        },
        // What was refused is no longer what the rows say
        refused_drop: function () {
            if (this.adding !== null) {
                this.adding.refused = '';
            }
        },
        // In the row being added Enter in a field is its Add, and Esc its Cancel; a path's field has
        // both to itself while its list is open, and tells its Esc by press_escape
        press_key: function (list, event) {
            if ((list.key !== 'adding') || event.isComposing || event.defaultPrevented) {
                return;
            }
            if (event.key === 'Escape') {
                this.adding_cancel();
            }
            else if ((event.key === 'Enter') && (event.target.tagName === 'INPUT')) {
                this.adding_save();
            }
        },
        press_escape: function (folder) {
            if (this.is_adding(folder)) {
                this.adding_cancel();
            }
        },
        // A row that is there is kept as it is changed; the one being added waits for its Add
        row_save: function (row) {
            if (this.is_adding(row)) {
                return;
            }
            if (this.items.includes(row)) {
                this.keep();
            }
            else {
                this.picks_save();
            }
        },
        picks_save: async function () {
            this.error = '';
            this.error = await this.given_write(this.picks, this.folders, this.store);
        },
        // Databases, folders and a store written into the app's config, a folder of its machine
        // whose path is not typed yet left out: the service as the config has it, the three
        // replaced, the way Settings writes it. Returns why they were not kept, or ''
        given_write: async function (picks, folders, store) {
            this.saving = true;
            for (const folder of folders) {
                folder.kept = folder.path;
            }
            try {
                const {entry} = await config_entry('services', this.app.name);
                const service = Object.assign({}, entry, {
                    databases: picks.map(v => ({server: v.server, database: v.database, env: v.env})),
                    folders: folders.filter(v => v.path !== '').map(v => ({path: v.path, env: v.env})),
                });
                for (const key of ['databases', 'folders']) {
                    if (service[key].length === 0) {
                        delete service[key];
                    }
                }
                if (store === null) {
                    delete service.store;
                }
                else {
                    service.store = {server: store.server};
                }
                await control_call(`/api/v1/services/${encodeURIComponent(this.app.name)}`, 'PUT', {service});
                this.$emit('saved', this.app.name);
                return '';
            }
            catch (error) {
                return `Not kept: ${error.message}`;
            }
            finally {
                this.saving = false;
            }
        },
        click_copy: async function (item) {
            if (await to_clipboard(this.value_of(item))) {
                const self = this;
                this.copied = item.id;
                setTimeout(function () {
                    if (self.copied === item.id) {
                        self.copied = '';
                    }
                }, 1500);
            }
        },
        add: function (item) {
            const env = app_data_env_free(this.picks.concat(this.folders, this.items).map(v => v.env), item.env);
            this.adding_open('rest', Object.assign(item, {id: id_make(), env, env_own: false}));
        },
        keep: function () {
            storage_set(storage_name(this.app.name), JSON.stringify(this.items));
        },
        key_of: function (pick) {
            return `${pick.server}/${pick.database}`;
        },
        option_of: function (pick) {
            return this.groups.flatMap(v => v.options).find(v => v.key === this.key_of(pick)) || null;
        },
        // As the app finds it, its password left out: by the server's name on the databases'
        // network for an app in a container, on 127.0.0.1 at its port for a program on the
        // machine, and at its forward's port for a program on another
        url_of: function (pick) {
            const option = this.option_of(pick);
            if (option === null) {
                return `…://…:${DOTS}@…/${pick.database}`;
            }
            const engine = engine_of(option.server);
            const user = (option.database.user === null) ? '…' : option.database.user;
            const port = (option.forward === null) ? option.server.port : option.forward.to.port;
            const host = (this.app.runs_in === 'machine') ? `127.0.0.1:${port}` : `serviceman-db-${option.server.name}:${engine.port}`;
            if (option.server.engine === 'couchdb') {
                return `${engine.scheme}://${user}:${DOTS}@${host}`;
            }
            return `${engine.scheme}://${user}:${DOTS}@${host}/${pick.database}`;
        },
        // Why a pick will not reach the app as it is, or nothing; an Adminer with no wall is one,
        // and an Adminer given a MongoDB, which it does not speak
        pick_problem: function (pick) {
            const said = this.adding_says(pick);
            if (said !== '') {
                return said;
            }
            const given = this.option_of(pick);
            if (this.adminer && (pick.env === 'DATABASE_URL') && (given !== null) && (given.server.engine === 'mongodb')) {
                return 'Adminer opens SQL databases, not MongoDB';
            }
            if (this.adminer && (pick.env === 'DATABASE_URL') && (this.app.auth === null) && (given !== null)) {
                return 'Adminer opens on it only behind a wall: pick one in Settings';
            }
            if ((pick.env === '') || this.env_taken(pick.env, pick)) {
                return 'another row fills this variable too: one of them is lost';
            }
            if (this.servers === null) {
                return '';
            }
            const option = this.option_of(pick);
            if (option === null) {
                return `${pick.server} has no ${pick.database} now: its next start stops with that reason`;
            }
            if (option.disabled) {
                return `${option.label}: its next start stops with that reason`;
            }
            return '';
        },
        // An Adminer opens on DATABASE_URL, logged in, for whoever its wall lets in, and lets
        // nobody in without one (src/main/adminer)
        pick_says: function (pick) {
            const problem = this.pick_problem(pick);
            if (problem !== '') {
                return problem;
            }
            if (this.adminer && (pick.env === 'DATABASE_URL')) {
                return (this.app.auth === null) ? 'Adminer opens on it only behind a wall: pick one in Settings' : `Adminer opens on it, logged in, for whoever ${this.app.auth} lets in`;
            }
            const option = this.option_of(pick);
            if ((option !== null) && (option.server.engine === 'couchdb')) {
                return `its admin, at every start, and ${secret_env(pick.env)}, the secret it trusts a signed user name by`;
            }
            if ((option !== null) && (option.forward !== null)) {
                return `its own user and password, at every start, through the forward from ${option.server.title}`;
            }
            return 'its own user and password, at every start';
        },
        env_taken: function (env, row) {
            return this.picks.concat(this.folders, this.items).some(v => (v !== row) && (v.env === env));
        },
        // As the app finds it: mounted at /data/files in a container, then /data/files-2; on
        // its machine, the folder's own path, the one kept for it in the agent's data/
        folder_value: function (folder, index) {
            const at = this.is_adding(folder) ? this.folders.length : index;
            const suffix = (at === 0) ? '' : `-${at + 1}`;
            if (this.app.runs_in === 'container') {
                return `/data/files${suffix}`;
            }
            if (folder.path === null) {
                return `~/serviceman-agent/data/${this.app.name}/files${suffix}`;
            }
            return (folder.path === '') ? '…' : folder.path;
        },
        // Why a folder will not reach the app as it is, or nothing: as the config refuses one
        folder_problem: function (folder) {
            const said = this.adding_says(folder);
            if (said !== '') {
                return said;
            }
            if ((folder.env === '') || this.env_taken(folder.env, folder)) {
                return 'another row fills this variable too: one of them is lost';
            }
            return this.path_problem(folder);
        },
        path_problem: function (folder) {
            if (folder.path === null) {
                return '';
            }
            if (folder.path === '') {
                return 'type its full path, like /srv/photos';
            }
            if ((folder.path.startsWith('/') === false) || folder.path.endsWith('/') || folder.path.includes('//') || /(^|\/)\.\.?(\/|$)/.test(folder.path)) {
                return 'a full path, like /srv/photos';
            }
            if (/^\/(bin|boot|dev|etc|lib|lib32|lib64|proc|run|sbin|sys|usr)(\/|$)|^\/var\/lib\/serviceman(\/|$)/.test(folder.path)) {
                return 'a folder of the system\'s own: it gets a folder of its own, like /srv/photos';
            }
            const said = folder_found_said(folder.found, folder.path, '');
            return ((said !== null) && (said.tone === 'bad')) ? said.text : '';
        },
        // What a folder's row says of it, {text, tone}
        folder_says: function (folder) {
            const problem = this.folder_problem(folder);
            if (problem !== '') {
                return {text: problem, tone: 'bad'};
            }
            const said = folder_found_said(folder.found, folder.path, '');
            if (said !== null) {
                return said;
            }
            if (this.app.runs_in === 'container') {
                return {text: (folder.path === null) ? 'kept for it on its machine, mounted at every start' : `${folder.path} of its machine, mounted at every start`, tone: 'muted'};
            }
            return {text: (folder.path === null) ? 'kept for it on its machine, made at its next start' : 'made at its next start when it is not there', tone: 'muted'};
        },
        title_of: function () {
            return 'REST';
        },
        value_of: function (item) {
            return app_data_value(item, {name: this.app.name, kind: this.kind, host: this.host});
        },
        // What a row has to say of its own: a name left empty or given twice, in red; nothing
        // for the rest, as the line over the rows says it
        says_of: function (item) {
            const said = this.adding_says(item);
            if (said !== '') {
                return said;
            }
            if (this.runs && (item.env === '')) {
                return 'a variable needs a name';
            }
            if (this.runs && this.env_taken(item.env, item)) {
                return `another row fills ${item.env} too: one of them is lost`;
            }
            return '';
        },
    },
};

// A server's engine as its URL says it; one the page does not know is said by its own name
function engine_of(server)
{
    return ENGINES[server.engine] || {label: server.engine, scheme: server.engine, port: ''};
}

// The first of a server's forwards that listens on a port at a machine, one set aside only when
// no other does, or null; as database_url.js picks it
function forward_at(server, machine)
{
    const there = (server.forwards || []).filter(v => (v.to.here === false) && (v.to.remote === machine) && (v.to.port !== null));
    return there.find(v => v.off === false) || there[0] || null;
}

// The variable a CouchDB's secret comes in, beside its URL's (database_env.js says it the same)
function secret_env(env)
{
    return RE_URL_ENV.test(env) ? env.replace(RE_URL_ENV, '_SECRET$1') : `${env}_SECRET`;
}

// The name the sketch's rows of an app are kept under in this browser
function storage_name(name)
{
    return `serviceman.app_data.${name}`;
}

// The sketch's rows this browser kept for an app, REST alone; a database or a folder the sketch
// kept here before they were real is left out, and none when it kept something unreadable
function items_read(name)
{
    try {
        const kept = JSON.parse(storage_get(storage_name(name)));
        return Array.isArray(kept) ? kept.filter(v => v.kind === 'rest') : [];
    }
    catch {
        return [];
    }
}

function id_make()
{
    return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}

export default app_data_tab;
