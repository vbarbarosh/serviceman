import app_data_env_free from './app_data_env_free.js';
import database_env_given from './database_env_given.js';
import env_is_secret from './env_is_secret.js';
import env_lines_read from './env_lines_read.js';
import folder_field from './folder_field.js';
import folder_found_said from './folder_found_said.js';
import plural from './plural.js';
import secret_name_said from './secret_name_said.js';

const RE_NAME = /^[A-Za-z_][A-Za-z0-9_]*$/;
// A variable's _URL, with the number a second one of its name has
const RE_URL_ENV = /_URL(_\d+)?$/;
// The names a database picked is given until one is typed, by the kind of its server
const RE_NAME_GIVEN = /^(DATABASE|COUCHDB|MONGODB)_URL(_\d+)?$/;
// A folder of the system's own, which the config refuses
const RE_SYSTEM = /^\/(bin|boot|dev|etc|lib|lib32|lib64|proc|run|sbin|sys|usr)(\/|$)|^\/var\/lib\/serviceman(\/|$)/;

const TITLES = {
    env: 'New variable',
    folder: 'New folder',
    database: 'New database',
    secret: 'New secret',
};

// One thing a service is given, asked where its row stands or will stand: a variable or a few, a
// folder, a database, a secret its program reads by name; and whether one is to be taken away.
// Nothing is written and nothing restarts before its button; Cancel leaves all as it was.
//
//     kind     'env', 'folder', 'database', 'secret' or 'drop'
//     was      the row it changes or takes away (service_variable_rows), null for a new one
//     app      the service, as the status has it
//     taken    the names the other rows fill
//     groups   the databases it may be given (app_databases), null until they are read
//     couches  the CouchDBs a store for each user may be in, none where it cannot have one
//     none     why there is no database to pick, where there is none
//     library  the names of the library's secrets, to copy a value from
//     keeps    whether a variable can be kept out of the config: a program's, not an image's
//     base     where its machine's folders are read (folder_field)
//     index    how many folders come before the one asked here
//     when     what its button leads to: 'notes restarts', 'at its next start'
//     busy     its answer is on its way
//     trouble  why the last answer was not taken, or ''
//
// Emits: save(change), as service_variables_change takes it, or {kind: 'secret', name, value,
// copy_from}; cancel; changed(whether anything in it differs from what it opened with);
// new_database, one to be made
const variable_form = {
    template: `
<form class="fact-form" :class="{'fact-form-drop': (kind === 'drop')}" @submit.prevent="click_save" @keydown.esc="press_escape">
    <p v-if="(kind === 'drop')" class="var-line"><b>Take {{ was.name }} away?</b> <span>{{ drop_says }}</span></p>
    <template v-else-if="(kind === 'env')">
        <div v-for="row of rows" :key="row.key" class="var-line var-asked">
            <input v-model.trim="row.name" class="var-name" :class="{wrong: (name_problem(row) !== '')}" :readonly="is_kept" placeholder="NAME" spellcheck="false" autocomplete="off" autocapitalize="off" aria-label="The name of the variable" @input="input_name($event, row)" @paste="paste_lines($event, row)">
            <span class="muted">=</span>
            <input v-model="row.value" class="var-value" :placeholder="(is_kept ? plural(was.length, '# character kept: type the new value', '# characters kept: type the new value') : 'its value')" spellcheck="false" autocomplete="off" aria-label="Its value" @input="guess_secret(row)" @paste="paste_lines($event, row)">
            <label v-if="keeps" class="check" title="Kept out of serviceman.json, and no page shows it again"><input type="checkbox" :checked="row.secret" :disabled="is_kept" @change="pick_secret(row, $event.target.checked)"> secret</label>
            <button v-if="(rows.length > 1)" type="button" class="fact-edit" title="Leave this one out" aria-label="Leave this one out" @click="click_leave_out(row)"><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>
        </div>
    </template>
    <template v-else-if="(kind === 'folder')">
        <div class="var-line">
            <b v-if="(was === null)">{{ TITLES[kind] }}</b>
            <label class="check"><input type="radio" value="kept" :checked="(path === null)" @change="path = null"> kept for it on {{ machine }}</label>
            <label class="check"><input type="radio" value="there" :checked="(path !== null)" @change="path = ''"> one that is there</label>
        </div>
        <folder-field v-if="(path !== null)" v-model="path" :base="base" :where="machine" none_says="it will be made" use_row full placeholder="/srv/photos" aria-label="The folder on its machine" @found="found = $event" @escape="press_escape"/>
        <div class="var-line var-fill">
            <input v-model="env" class="var-name" :class="{wrong: (env_problem !== '')}" spellcheck="false" autocomplete="off" aria-label="The variable it fills" @input="input_env">
            <span class="muted">=</span>
            <code class="var-shown" :title="folder_value">{{ folder_value }}</code>
        </div>
    </template>
    <template v-else-if="(kind === 'database')">
        <div class="var-line">
            <b v-if="(was === null)">{{ TITLES[kind] }}</b>
            <select v-if="has_choice" v-model="picked" aria-label="Which database" @change="change_picked">
                <option v-if="is_gone" :value="picked">{{ picked }}, not there now</option>
                <optgroup v-for="group of (is_store_row ? [] : groups)" :key="group.server" :label="group.label">
                    <option v-for="option of group.options" :key="option.key" :value="option.key" :disabled="option.disabled">{{ option.label }}</option>
                </optgroup>
                <optgroup v-if="(couches.length > 0) && ((was === null) || is_store_row)" label="A store for each user">
                    <option v-for="server of couches" :key="server.name" :value="('store:' + server.name)">a database of their own for each user · {{ server.name }} on {{ server.title }}</option>
                </optgroup>
            </select>
            <span v-else class="muted">{{ none }}</span>
        </div>
        <div v-if="is_store" class="var-line var-fill"><code class="var-shown">/_couch</code> <span class="muted">at its own address, for whoever {{ app.auth }} signs in</span></div>
        <div v-else-if="has_choice" class="var-line var-fill">
            <input v-model="env" class="var-name" :class="{wrong: (env_problem !== '')}" spellcheck="false" autocomplete="off" aria-label="The variable it fills" @input="input_env">
            <span class="muted">=</span>
            <code class="var-shown" :title="((option === null) ? null : option.url)">{{ (option === null) ? '…' : option.url }}</code>
        </div>
    </template>
    <template v-else>
        <div class="var-line var-asked">
            <input v-model.trim="name" class="var-name" :class="{wrong: (secret_problem !== '')}" :readonly="(was !== null)" placeholder="credentials" spellcheck="false" autocomplete="off" aria-label="The name of the secret">
            <span class="muted">=</span>
            <input v-model="value" class="var-value" :placeholder="((was === null) ? 'its value' : plural(was.length, '# character kept: type the new value', '# characters kept: type the new value'))" spellcheck="false" autocomplete="off" aria-label="Its value" @input="copy_from = ''">
            <select v-if="(library.length > 0)" v-model="copy_from" aria-label="Copy its value from the library" @change="value = ''">
                <option value="">or copy from…</option>
                <option v-for="item of library" :key="item" :value="item">{{ item }}</option>
            </select>
        </div>
        <p class="var-line muted">No variable: the program reads it with&nbsp;<code>secrets {{ name || '&lt;name&gt;' }}</code></p>
    </template>
    <p v-if="(said !== '')" class="var-line" :class="(is_wrong ? 'bad' : 'muted')" :role="(is_wrong ? 'alert' : null)">{{ said }}</p>
    <div class="fact-form-acts">
        <button v-if="((kind === 'env') && (was === null))" type="button" class="link" @click="click_another">+ another</button>
        <button v-if="((kind === 'env') && (was === null) && keeps)" type="button" class="link" title="What a program reads with secrets <name>, in place of a variable" @click="$emit('kind', 'secret')">or a secret it reads by name</button>
        <button v-if="((kind === 'database') && (was === null))" type="button" :class="(has_choice ? 'link' : 'primary')" @click="$emit('new_database')">Make a new one…</button>
        <span class="muted">{{ when }}</span>
        <button type="button" :disabled="busy" @click="$emit('cancel')">Cancel</button>
        <button v-if="((kind !== 'database') || has_choice)" type="submit" :class="((kind === 'drop') ? 'danger' : 'primary')" :disabled="busy"><span v-if="busy" class="spin"/>{{ label }}</button>
    </div>
</form>
`,
    components: {'folder-field': folder_field},
    props: {
        kind: {type: String, required: true},
        was: {type: Object, default: null},
        app: {type: Object, required: true},
        taken: {type: Array, required: true},
        groups: {type: Array, default: null},
        couches: {type: Array, default: () => []},
        none: {type: String, default: ''},
        library: {type: Array, default: () => []},
        keeps: {type: Boolean, default: false},
        base: {type: String, default: ''},
        index: {type: Number, default: 0},
        when: {type: String, default: ''},
        busy: {type: Boolean, default: false},
        trouble: {type: String, default: ''},
    },
    emits: ['cancel', 'changed', 'kind', 'new_database', 'save'],
    data: function () {
        // rows: the variables asked; env: the variable a folder or a database fills; path: the
        // folder, null for the one kept for it, and found, what is at it; picked: the database's
        // key, or store:<server>; name, value, copy_from: a secret; tried: its button was pressed
        const {kind, was} = this;
        const is_new = (was === null);
        const wanted = is_new ? app_data_env_free(this.taken, 'FILES_DIR') : was.name;
        return {
            TITLES,
            rows: (kind === 'env') ? [row_of(is_new ? '' : was.name, (is_new || (was.value === undefined)) ? '' : was.value, (is_new === false) && (was.kind === 'kept'), is_new)] : [],
            env: wanted,
            path: (is_new || (was.path === undefined)) ? null : was.path,
            found: null,
            picked: picked_of(was),
            name: is_new ? '' : was.name,
            value: '',
            copy_from: '',
            tried: false,
        };
    },
    computed: {
        machine: function () {
            return ((this.app.remotes === undefined) || (this.app.remotes.length === 0)) ? 'its machine' : this.app.remotes[0];
        },
        // A variable kept for it: its name stays, and its value is typed anew
        is_kept: function () {
            return (this.was !== null) && (this.was.kind === 'kept');
        },
        is_store_row: function () {
            return (this.was !== null) && (this.was.kind === 'store');
        },
        is_store: function () {
            return this.picked.startsWith('store:');
        },
        options: function () {
            return ((this.groups === null) ? [] : this.groups).flatMap(v => v.options);
        },
        option: function () {
            return this.options.find(v => (v.key === this.picked)) || null;
        },
        // The first it may be given and has not, or null
        option_free: function () {
            return this.options.find(v => (v.disabled === false) && (this.taken.includes(`database:${v.key}`) === false)) || null;
        },
        // Whether there is anything to pick, the one it has among it; nothing before they are read
        has_choice: function () {
            return (this.groups !== null) && ((this.was !== null) || (this.couches.length > 0) || (this.option_free !== null));
        },
        is_gone: function () {
            const is_there = this.is_store ? this.couches.some(v => (`store:${v.name}` === this.picked)) : (this.option !== null);
            return (this.picked !== '') && (is_there === false);
        },
        // As the app finds it: mounted at /data/files in a container, then /data/files-2; on its
        // machine, the folder's own path, the one kept for it in the agent's data/
        folder_value: function () {
            const suffix = (this.index === 0) ? '' : `-${this.index + 1}`;
            if (this.app.runs_in === 'container') {
                return `/data/files${suffix}`;
            }
            if (this.path === null) {
                return `~/serviceman-agent/data/${this.app.name}/files${suffix}`;
            }
            return (this.path === '') ? '…' : this.path;
        },
        env_problem: function () {
            if (this.env === '') {
                return this.tried ? 'It fills a variable: that one needs a name.' : '';
            }
            return this.taken.includes(this.env) ? `${this.env} is filled by another row.` : '';
        },
        // Why a folder will not reach the app as it is, or '': as the config refuses one
        path_problem: function () {
            const path = this.path;
            if ((path === null) || ((path === '') && (this.tried === false))) {
                return '';
            }
            if ((path.startsWith('/') === false) || path.endsWith('/') || path.includes('//') || /(^|\/)\.\.?(\/|$)/.test(path)) {
                return 'A folder needs its full path, like /srv/photos.';
            }
            if (RE_SYSTEM.test(path)) {
                return 'That is a folder of the system\'s own: give it one of its own, like /srv/photos.';
            }
            const said = folder_found_said(this.found, path, '');
            return ((said !== null) && (said.tone === 'bad')) ? said.text : '';
        },
        secret_problem: function () {
            if (this.tried && (this.name === '')) {
                return 'A secret needs a name.';
            }
            if ((this.was === null) && this.taken.includes(`secret:${this.name}`)) {
                return `${this.name} is there already: its pencil changes it.`;
            }
            if (this.tried && (this.value === '') && (this.copy_from === '')) {
                return 'A secret needs a value: type one, or copy one from the library.';
            }
            return secret_name_said(this.name);
        },
        // What is wrong with it as it stands, or '': what is typed wrong at once, what is only
        // empty once its button was pressed
        problem: function () {
            if (this.kind === 'env') {
                return this.rows.map(v => this.name_problem(v) || this.value_problem(v)).find(v => (v !== '')) || '';
            }
            if (this.kind === 'folder') {
                return this.path_problem || this.env_problem;
            }
            if (this.kind === 'secret') {
                return this.secret_problem;
            }
            return ((this.kind === 'database') && (this.is_store === false)) ? this.env_problem : '';
        },
        is_wrong: function () {
            return (this.trouble !== '') || (this.problem !== '');
        },
        // The line over its buttons: what is wrong, or what is worth knowing of what is picked
        said: function () {
            if (this.is_wrong) {
                return this.problem || this.trouble;
            }
            if (this.kind === 'folder') {
                const found = folder_found_said(this.found, this.path, '');
                return (found === null) ? '' : found.text;
            }
            if ((this.kind === 'env') && this.rows.some(v => v.secret)) {
                return 'A secret is kept out of serviceman.json, and no page shows it again.';
            }
            if ((this.kind === 'env') && (this.keeps === false) && this.rows.some(v => env_is_secret(v.name, v.value))) {
                return 'Its row shows dots in place of it; serviceman.json has it as it is typed.';
            }
            if ((this.kind === 'database') && (this.option !== null) && (this.option.server.engine === 'couchdb')) {
                return `As its admin, with ${secret_env(this.env)}, the secret it trusts a signed user name by.`;
            }
            return '';
        },
        // What goes with the row and what stays
        drop_says: function () {
            return {
                env: '',
                kept: 'Its value goes with it.',
                database: `The database itself stays, on ${this.was.server}.`,
                folder: (this.was.path === null) ? `What is in it stays on ${this.machine}.` : `${this.was.path} itself stays on ${this.machine}.`,
                store: `What each user has there stays on ${this.was.server}.`,
                secret: 'The program finds it no more.',
            }[this.was.kind];
        },
        label: function () {
            if (this.kind === 'drop') {
                return 'Take away';
            }
            return (this.was === null) ? ((this.rows.length > 1) ? `Add ${this.rows.length}` : 'Add') : 'Save';
        },
        // What it opened with, to tell whether anything was typed since
        fields: function () {
            return JSON.stringify([this.rows.map(v => [v.name, v.value, v.secret]), this.env, this.path, this.picked, this.name, this.value, this.copy_from]);
        },
    },
    watch: {
        fields: function (fields) {
            this.$emit('changed', (fields !== this.fields_first));
        },
        // The first it may be given, once the databases are read
        groups: function () {
            this.pick_first();
        },
    },
    created: function () {
        this.pick_first();
        this.fields_first = this.fields;
    },
    mounted: function () {
        const field = this.$el.querySelector('input:not([type="checkbox"], [type="radio"], [readonly]), select');
        if ((this.kind !== 'drop') && (field !== null)) {
            field.focus({preventScroll: true});
        }
        this.$el.scrollIntoView({block: 'nearest'});
    },
    methods: {
        plural,
        // The database form opens with the first it can have, under a name of its kind; that is
        // no change of anybody's
        pick_first: function () {
            if ((this.kind !== 'database') || (this.picked !== '')) {
                return;
            }
            if (this.option_free !== null) {
                this.picked = this.option_free.key;
                this.env = app_data_env_free(this.taken, database_env_given(this.option_free.server.engine));
            }
            else if (this.couches.length > 0) {
                this.picked = `store:${this.couches[0].name}`;
            }
            this.fields_first = this.fields;
        },
        // A name it was given and not typed follows the kind of server picked: COUCHDB_URL for a
        // CouchDB, MONGODB_URL for a MongoDB, DATABASE_URL for the others
        change_picked: function () {
            if ((this.option !== null) && RE_NAME_GIVEN.test(this.env)) {
                const given = database_env_given(this.option.server.engine);
                this.env = this.env.startsWith(given) ? this.env : app_data_env_free(this.taken, given);
            }
        },
        // A variable's name as an env takes it: letters, digits and _, upper case
        input_env: function () {
            this.env = this.env.toUpperCase().replace(/[^A-Z0-9_]/g, '');
        },
        // NAME=value written in the name's box is the name and the value: from its = on the keys go
        // to the value's box
        input_name: function (event, row) {
            const at = row.name.indexOf('=');
            if (at > 0) {
                row.value = row.name.slice(at + 1) + row.value;
                row.name = row.name.slice(0, at).trim();
                event.target.closest('.var-asked').querySelector('.var-value').focus();
            }
            this.guess_secret(row);
        },
        // Lines of an env file pasted are a row each; one line in a value's box is a value
        paste_lines: function (event, row) {
            const found = env_lines_read(event.clipboardData.getData('text'));
            const is_value = event.target.classList.contains('var-value');
            if ((this.was !== null) || (found.length < (is_value ? 2 : 1))) {
                return;
            }
            event.preventDefault();
            const at = this.rows.indexOf(row);
            const is_empty = (row.name === '') && (row.value === '');
            this.rows.splice(is_empty ? at : at + 1, is_empty ? 1 : 0, ...found.map(v => row_of(v.name, v.value, this.keeps && env_is_secret(v.name, v.value), true)));
        },
        // One that looks like a secret is ticked as one, until its box was pressed
        guess_secret: function (row) {
            if (this.keeps && row.guessed) {
                row.secret = env_is_secret(row.name, row.value);
            }
        },
        pick_secret: function (row, on) {
            row.secret = on;
            row.guessed = false;
        },
        click_another: function () {
            this.rows.push(row_of('', '', false, true));
            this.$nextTick(function () {
                Array.from(this.$el.querySelectorAll('.var-name')).pop().focus();
            });
        },
        click_leave_out: function (row) {
            this.rows.splice(this.rows.indexOf(row), 1);
        },
        name_problem: function (row) {
            if (row.name === '') {
                return this.tried ? 'A variable needs a name.' : '';
            }
            if (RE_NAME.test(row.name) === false) {
                return `${row.name} is no name for a variable: letters, digits and _, and no digit first.`;
            }
            if (this.rows.some(v => (v !== row) && (v.name === row.name))) {
                return `${row.name} is here twice.`;
            }
            return this.taken.includes(row.name) ? `${row.name} is there already: its pencil changes it.` : '';
        },
        value_problem: function (row) {
            return (this.tried && row.secret && (row.value === '')) ? `${row.name} needs a value.` : '';
        },
        // Esc is Cancel, while there is nothing to lose and no answer to wait for
        press_escape: function () {
            if ((this.fields === this.fields_first) && (this.busy === false)) {
                this.$emit('cancel');
            }
        },
        click_save: function () {
            this.tried = true;
            if ((this.problem !== '') || this.busy) {
                return;
            }
            this.$emit('save', this.change_of());
        },
        change_of: function () {
            const {kind, was} = this;
            if (kind === 'env') {
                return {kind, was, rows: this.rows.map(v => ({name: v.name, value: v.value, secret: v.secret}))};
            }
            if (kind === 'folder') {
                return {kind, was, folder: {path: this.path, env: this.env}};
            }
            if (kind === 'secret') {
                return {kind, was, name: this.name, value: this.value, copy_from: this.copy_from};
            }
            if (kind === 'drop') {
                return {kind, was};
            }
            const at = this.picked.indexOf('/');
            return this.is_store ? {kind: 'store', was, store: {server: this.picked.slice('store:'.length)}} : {kind, was, pick: {server: this.picked.slice(0, at), database: this.picked.slice(at + 1), env: this.env}};
        },
    },
};

let made = 0;

// One variable asked; guessed: whether its tick is still this page's guess
function row_of(name, value, secret, guessed)
{
    made++;
    return {key: made, name, value, secret, guessed};
}

// The variable a CouchDB's secret comes in, beside its URL's (database_env.js says it the same)
function secret_env(env)
{
    return RE_URL_ENV.test(env) ? env.replace(RE_URL_ENV, '_SECRET$1') : `${env}_SECRET`;
}

// The key of the database a row has, or of its store; '' for a new one
function picked_of(was)
{
    if ((was === null) || (was.server === undefined)) {
        return '';
    }
    return (was.kind === 'store') ? `store:${was.server}` : `${was.server}/${was.database}`;
}

export default variable_form;
