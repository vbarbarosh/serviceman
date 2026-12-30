import app_databases from './app_databases.js';
import app_kind_of from './app_kind_of.js';
import config_entry from './config_entry.js';
import control_call from './control_call.js';
import env_is_secret from './env_is_secret.js';
import remote_fs_base from './remote_fs_base.js';
import secret_write from './secret_write.js';
import service_variable_rows from './service_variable_rows.js';
import service_variables_change from './service_variables_change.js';
import state_read from './state_read.js';
import variable_form from './variable_form.js';

// What stands for a value the page does not show
const DOTS = '•'.repeat(8);
// The kinds of app serviceman starts itself, and so puts the variables in the env of
const KINDS_STARTED = ['app folder', 'docker image', 'program'];
const OPEN_NONE = {key: '', kind: '', was: null};

// What a service is given, a row each on its page: its variables, and the folders and databases
// that fill one. Each has its pencil and its ×, and + adds one: a form opens in place, and
// nothing is written and nothing restarts before its button. A variable is in the service's entry
// in the config, or kept out of it, shown by its length alone; a database is one of the Databases
// page, handed over as its own user's URL, which this page never sees whole; a folder is kept for
// it on its machine, or one of that machine. A store for each user is a CouchDB of that page at
// /_couch on the app's own address, a database of their own for each user its wall signs in.
//
//     view     the service, as the status has it
//     entry    the same, as the config has it
//     stands   how it stands, as its other card is told: up, stopped, asleep, failed, away, served
//     locked   whether something typed beside waits for its Save
//
// Emits: saved; restart, for what ran with the ones before; changed(whether something typed
// here waits for its button); files, its Files asked for; new_database, one to be made for it
const service_variables = {
    template: `
<section class="card one-card vars" :aria-label="title">
    <div class="card-head facts-head">
        <h2>{{ title }}</h2>
        <span class="muted">{{ rows.length }}</span>
        <span class="facts-acts">
            <button v-for="item of adds" :key="item.kind" type="button" class="link" :class="{on: ((open.key === 'new') && (open.kind === item.kind))}" :disabled="off" :title="item.says" @click="click_add(item.kind)">+ {{ item.label }}</button>
        </span>
    </div>
    <p v-for="item of unread_all" :key="item.text" class="fact-none"><span class="bad">{{ item.text }}</span> <button type="button" class="link" @click="item.again">Try again</button></p>
    <div class="fact-rows">
        <div v-for="row of rows" :key="row.key" class="fact" :class="{open: (open.key === row.key)}">
            <div class="fact-row var-row">
                <code class="fact-name" :title="row.name">{{ row.name }}</code>
                <span class="fact-says" :title="said[row.key].title"><code v-if="(said[row.key].code !== '')">{{ said[row.key].code }}</code><span v-if="(said[row.key].text !== '')" class="muted">{{ said[row.key].text }}</span><span v-if="(said[row.key].bad !== '')" class="bad">{{ said[row.key].bad }}</span></span>
                <span class="fact-acts">
                    <button type="button" class="fact-edit" :class="{on: ((open.key === row.key) && (open.kind !== 'drop'))}" :disabled="off" title="Change it" :aria-label="('Change ' + row.name)" @click="click_change(row)"><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M4 20h4L19.5 8.5a2.1 2.1 0 0 0-3-3L5 17z"/></svg></button>
                    <button type="button" class="fact-edit" :class="{on: ((open.key === row.key) && (open.kind === 'drop'))}" :disabled="off" title="Take it away" :aria-label="('Take ' + row.name + ' away')" @click="open_as(row.key, 'drop', row)"><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>
                </span>
            </div>
            <variable-form v-if="(open.key === row.key)" :key="(open.key + open.kind)" v-bind="form" @save="save" @cancel="close" @changed="typed"/>
        </div>
    </div>
    <variable-form v-if="(open.key === 'new')" :key="open.kind" v-bind="form" @save="save" @cancel="close" @changed="typed" @kind="open_as('new', $event, null)" @new_database="$emit('new_database')"/>
    <p v-else-if="(rows.length === 0)" class="fact-none muted">{{ none_says }}</p>
    <p v-if="(kind === 'compose folder')" class="fact-none muted">Its own variables are in <code>env</code> and <code>compose.yaml</code>, in its <button type="button" class="link" @click="$emit('files')">Files</button>.</p>
</section>
`,
    components: {'variable-form': variable_form},
    props: {
        view: {type: Object, required: true},
        entry: {type: Object, required: true},
        stands: {type: String, required: true},
        locked: {type: Boolean, default: false},
    },
    emits: ['changed', 'files', 'new_database', 'restart', 'saved'],
    data: function () {
        // env and secrets: what is kept for it out of the config, [{name, length}]; library: the
        // names of the library's; unread: why they could not be read, or ''
        // servers: the Databases page's, null until read; servers_trouble: why they could not be
        // open: the form that is open, {key, kind, was}, key a row's or 'new'; typing: whether
        // anything was typed in it; busy and trouble: how its answer goes
        return {env: [], secrets: [], library: [], unread: '', servers: null, servers_trouble: '', open: OPEN_NONE, typing: false, busy: false, trouble: ''};
    },
    computed: {
        kind: function () {
            return app_kind_of(this.view);
        },
        started: function () {
            return KINDS_STARTED.includes(this.kind);
        },
        // What serviceman does not start reads no variable: it has a store at the most
        title: function () {
            return (this.started || (this.kind === 'compose folder')) ? 'Variables' : 'Data';
        },
        // It is handed a database: an app serviceman starts, and a compose folder, whose start
        // writes the database into its env (docker_folder_databases_put)
        takes_databases: function () {
            return this.started || (this.kind === 'compose folder');
        },
        adds: function () {
            const out = [];
            if (this.started) {
                out.push({kind: 'env', label: 'Variable', says: 'A NAME it reads, with its value; a few at once, or lines of an env file pasted'});
                out.push({kind: 'folder', label: 'Folder', says: 'A folder that outlives it: kept for it, or one of its machine'});
            }
            if (this.takes_databases) {
                out.push({kind: 'database', label: 'Database', says: 'A database of the Databases page, or a store for each user'});
            }
            else if ((this.couches.length > 0) && ((this.entry.store === undefined) || (this.entry.store === null))) {
                out.push({kind: 'database', label: 'Store for each user', says: 'A database of their own for each user its wall signs in'});
            }
            return out;
        },
        rows: function () {
            return service_variable_rows(this.entry, this.env, this.secrets);
        },
        // The pencils wait while something is typed, here or beside: nothing of it is lost to a
        // press on another
        off: function () {
            return this.busy || this.typing || this.locked;
        },
        groups: function () {
            return (this.servers === null) ? null : app_databases(this.servers, this.view);
        },
        options: function () {
            return ((this.groups === null) ? [] : this.groups).flatMap(v => v.options);
        },
        // The CouchDBs a store for each user may be in: with no wall nothing says who the user is
        couches: function () {
            if ((this.view.auth === null) || (this.view.auth === undefined)) {
                return [];
            }
            return ((this.servers === null) ? [] : this.servers).filter(v => (v.engine === 'couchdb') && (v.phase === 'up'));
        },
        // What could not be read, each with what reads it again; of the databases the form that asks
        // which says it while it is open
        unread_all: function () {
            const out = [];
            if (this.unread !== '') {
                out.push({text: this.unread, again: this.secrets_read});
            }
            if ((this.servers_trouble !== '') && (this.open.kind !== 'database')) {
                out.push({text: this.servers_trouble, again: this.servers_read});
            }
            return out;
        },
        // Why there is no database to give it, for the form that asks which
        databases_none: function () {
            if (this.servers === null) {
                return this.servers_trouble || 'reading the databases…';
            }
            if (this.options.some(v => (v.disabled === false))) {
                return 'It has every database it reaches already.';
            }
            const machine = this.view.remotes[0] || 'its machine';
            const reach = this.options.find(v => v.reach);
            if (reach !== undefined) {
                return `${reach.database.name} on ${reach.server.name} is brought to ${machine}'s 127.0.0.1, which a container does not reach: a program there picks it.`;
            }
            return `No database on ${machine}, or brought to it, to pick.`;
        },
        // Adminer's own image, which opens on DATABASE_URL logged in (adminer_login_put)
        adminer: function () {
            return (typeof this.view.image === 'string') && /^(.*\/)?adminer(:[^/]*)?$/.test(this.view.image);
        },
        // What each row says after its name, by its key: {code, text, bad, title}
        said: function () {
            return Object.fromEntries(this.rows.map(v => [v.key, Object.assign({code: '', text: '', bad: '', title: null}, this.said_of(v))]));
        },
        none_says: function () {
            if (this.started) {
                return 'None yet: a variable is a NAME it reads, with a value. A folder and a database come to it as one too.';
            }
            if (this.kind === 'compose folder') {
                return 'None yet: a database comes to it as a variable, its URL.';
            }
            if (this.servers === null) {
                return (this.servers_trouble === '') ? 'reading the databases…' : 'None yet.';
            }
            return (this.couches.length === 0) ? 'None yet. A store for each user its wall signs in needs a CouchDB that is up: the Databases page makes one.' : 'None yet. A store for each user gives everyone its wall signs in a database of their own.';
        },
        // What a form's button leads to, by how it stands; a store is answered at the door
        when: function () {
            const is_store = (this.takes_databases === false) || ((this.open.was !== null) && (this.open.was.kind === 'store'));
            const is_secret = (this.open.kind === 'secret') || ((this.open.was !== null) && (this.open.was.kind === 'secret'));
            if (is_store || is_secret) {
                return '';
            }
            return (this.stands === 'up') ? `${this.view.name} restarts` : 'at its next start';
        },
        // What the open form is given
        form: function () {
            const {key, kind, was} = this.open;
            const others = this.rows.filter(v => (v.key !== key));
            const folders = this.rows.filter(v => (v.kind === 'folder'));
            return {
                kind,
                was,
                app: this.view,
                taken: others.filter(v => (v.kind !== 'store')).map(v => ({database: v.name, secret: `secret:${v.name}`}[v.kind] || v.name)).concat(others.filter(v => (v.kind === 'database')).map(v => `database:${v.server}/${v.database}`)),
                groups: (this.takes_databases || (this.groups === null)) ? this.groups : [],
                couches: others.some(v => (v.kind === 'store')) ? [] : this.couches,
                none: this.databases_none,
                library: this.library,
                keeps: (this.view.type === 'shell'),
                base: remote_fs_base(this.view.remotes[0] || ''),
                index: ((was !== null) && (was.kind === 'folder')) ? was.index : folders.length,
                when: this.when,
                busy: this.busy,
                trouble: this.trouble,
            };
        },
    },
    watch: {
        typing: function (on) {
            this.$emit('changed', on);
        },
    },
    created: function () {
        if (this.view.type === 'shell') {
            this.secrets_read();
        }

        // The databases it has are said by what they are now, and a page's one offer is a CouchDB
        if (this.rows.some(v => (v.server !== undefined)) || ((this.takes_databases === false) && (this.view.auth !== null))) {
            this.servers_read();
        }
    },
    methods: {
        said_of: function (row) {
            const length = (row.kind === 'env') ? row.value.length : row.length;
            const counted = `${length} ${(length === 1) ? 'character' : 'characters'}`;
            if (row.kind === 'env') {
                const is_secret = env_is_secret(row.name, row.value);
                return is_secret ? {code: DOTS, text: ` ${counted}`, title: 'In serviceman.json as it is; its pencil shows it'} : {code: row.value, title: row.value};
            }
            if (row.kind === 'kept') {
                return {code: DOTS, text: ` ${counted}`, title: 'Kept out of serviceman.json: no page shows it'};
            }
            if (row.kind === 'secret') {
                return {code: DOTS, text: ` ${counted} · read with secrets ${row.name}`, title: `No variable: the program reads it with secrets ${row.name}`};
            }
            if (row.kind === 'folder') {
                const suffix = (row.index === 0) ? '' : `-${row.index + 1}`;
                const machine = this.view.remotes[0] || 'its machine';
                if (this.view.runs_in === 'container') {
                    return {code: `/data/files${suffix}`, text: (row.path === null) ? ` · kept for it on ${machine}` : ` · ${row.path} on ${machine}`};
                }
                return (row.path === null) ? {code: `data/${this.view.name}/files${suffix}`, text: ` · kept for it on ${machine}`} : {code: row.path, text: ` · on ${machine}`};
            }
            const server = (this.servers === null) ? undefined : this.servers.find(v => (v.name === row.server));
            const place = (server === undefined) ? row.server : `${row.server} on ${server.title}`;
            if (row.kind === 'store') {
                return {text: `a database for each user · ${place}`, bad: this.store_trouble(row, server)};
            }
            const option = this.options.find(v => (v.key === `${row.server}/${row.database}`));
            return {code: row.database, text: ` · ${place}`, bad: this.database_trouble(row, option), title: (option === undefined) ? null : option.url};
        },
        // Why a database will not reach the app as it is, or ''; an Adminer opens on DATABASE_URL
        // logged in, for whoever its wall lets in: with none it lets nobody in, and MongoDB is
        // nothing it speaks (src/main/adminer)
        database_trouble: function (row, option) {
            if (this.servers === null) {
                return '';
            }
            if (option === undefined) {
                return ' · not there now: its next start stops with that';
            }
            if (option.disabled) {
                return ` · ${option.why || 'not up'}: its next start stops with that`;
            }
            if (this.adminer && (row.name === 'DATABASE_URL') && (option.server.engine === 'mongodb')) {
                return ' · Adminer opens SQL databases, not MongoDB';
            }
            return (this.adminer && (row.name === 'DATABASE_URL') && (this.view.auth === null)) ? ' · Adminer opens on it only behind a wall: Address, on the left' : '';
        },
        store_trouble: function (row, server) {
            if ((this.view.auth === null) || (this.view.auth === undefined)) {
                return ' · no wall in front of it says who the user is: Address, on the left';
            }
            if (this.servers === null) {
                return '';
            }
            return (server === undefined) ? ' · not there now' : ((server.phase === 'up') ? '' : ' · not up: see Databases');
        },
        secrets_read: async function () {
            this.unread = '';
            try {
                const loaded = await control_call('/api/v1/secrets', 'GET');
                this.secrets_take(loaded);
            }
            catch (error) {
                this.unread = `What is kept for it could not be read: ${error.message}`;
            }
        },
        secrets_take: function (loaded) {
            const name = this.view.name;
            this.env = loaded.env.filter(v => (v.service === name));
            this.secrets = loaded.services.filter(v => (v.service === name));
            this.library = loaded.global.map(v => v.name);
        },
        servers_read: async function () {
            this.servers_trouble = '';
            try {
                this.servers = (await control_call('/api/v1/databases', 'GET')).servers;
            }
            catch (error) {
                this.servers_trouble = `The databases could not be read: ${error.message}`;
            }
        },
        open_as: function (key, kind, was) {
            const is_open = (this.open.key === key) && (this.open.kind === kind);
            this.close();
            if (is_open) {
                return;
            }
            this.open = {key, kind, was};
            if (kind === 'database') {
                this.servers_read();
            }
        },
        click_add: function (kind) {
            this.open_as('new', kind, null);
        },
        click_change: function (row) {
            this.open_as(row.key, {kept: 'env', store: 'database'}[row.kind] || row.kind, row);
        },
        close: function () {
            this.open = OPEN_NONE;
            this.typing = false;
            this.trouble = '';
        },
        typed: function (on) {
            this.typing = on;
        },
        // What a form asked, written; what ran is restarted once, by the call that keeps a
        // variable out of the config or by the page
        save: async function (change) {
            const was_up = (this.stands === 'up');
            this.busy = true;
            this.trouble = '';
            try {
                const is_secret = (change.kind === 'secret') || ((change.was !== null) && (change.was.kind === 'secret'));
                const is_restarted = is_secret ? await this.write_secret(change) : await this.write_entry(change);
                this.close();
                this.$emit('saved');
                if (was_up && (is_restarted === false)) {
                    this.$emit('restart');
                }
            }
            catch (error) {
                this.trouble = error.message;
            }
            finally {
                this.busy = false;
            }
        },
        // A secret its program reads by name: there from the next time it reads it
        write_secret: async function (change) {
            const {name, value, copy_from} = (change.kind === 'drop') ? {name: change.was.name, value: '', copy_from: ''} : change;
            const said = await secret_write((copy_from === '') ? {service: this.view.name, name, value} : {service: this.view.name, name, copy_from});
            if (said.error !== undefined) {
                throw new Error(said.error);
            }
            this.secrets_take(said);
            return true;
        },
        // Its entry in the config and what is kept out of it. Something new goes into the entry
        // first, so that what runs is restarted with all of it; what takes a row's place is kept
        // first, so that a value refused is still where it was. Whether what ran needs no more
        // restart.
        write_entry: async function (change) {
            const {entry} = await config_entry('services', this.view.name);
            const {service, kept} = service_variables_change(entry, change);
            if ((kept !== null) && (change.was !== null)) {
                await this.env_put(kept);
            }
            if (service !== null) {
                await this.entry_put(service);
            }
            if ((kept !== null) && (change.was === null)) {
                await this.env_put(kept).catch(e => this.entry_back(e, entry, service));
            }
            if (kept !== null) {
                await this.secrets_read();
            }
            if (service === null) {
                return true;
            }

            // A compose folder is started again by the save itself, and a store needs no restart
            // where the save left the app up
            const is_store = (change.kind === 'store') || ((change.kind === 'drop') && (change.was.kind === 'store'));
            return (this.kind === 'compose folder') || ((is_store || (kept !== null)) && (await this.is_up()));
        },
        entry_put: function (service) {
            return control_call(`/api/v1/services/${encodeURIComponent(this.view.name)}`, 'PUT', {service});
        },
        env_put: function (kept) {
            return control_call(`/api/v1/apps/${encodeURIComponent(this.view.name)}/env`, 'PUT', kept);
        },
        // All of an answer is written or none of it: with its secrets refused, its entry is as it
        // was. One that was started with them and failed (502) has started with the entry's as well.
        entry_back: async function (error, entry, service) {
            if (service !== null) {
                await this.entry_put(entry);
            }
            if ((service !== null) && (error.status === 502)) {
                this.$emit('restart');
            }
            throw error;
        },
        // Not known is no: a restart too many does less harm than none
        is_up: async function () {
            try {
                const found = (await state_read()).services.find(v => (v.name === this.view.name));
                return (found !== undefined) && (found.phase === 'running');
            }
            catch {
                return false;
            }
        },
    },
};

export default service_variables;
