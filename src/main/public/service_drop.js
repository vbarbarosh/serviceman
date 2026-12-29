import app_file_browser_add from './app_file_browser_add.js';
import app_files_pick from './app_files_pick.js';
import app_files_put from './app_files_put.js';
import app_github_add from './app_github_add.js';
import app_name_of from './app_name_of.js';
import app_page_put from './app_page_put.js';
import app_php_add from './app_php_add.js';
import app_socket_add from './app_socket_add.js';
import app_tailnet_url from './app_tailnet_url.js';
import apps_names_on from './apps_names_on.js';
import apps_suffix from './apps_suffix.js';
import file_is_page from './file_is_page.js';
import format_bytes from './format_bytes.js';
import https_off_of from './https_off_of.js';
import machine_tiles from './machine_tiles.js';
import page_under from './page_under.js';
import service_address from './service_address.js';
import to_clipboard from './to_clipboard.js';
import under_page from './under_page.js';

// A PHP app, given as one file, run on a machine: adminer.php
const RE_PHP = /\.php$/i;

// The forms of a new app that ask more than its files, each a page at /services/new/<its key>
const FORMS = {
    'file-browser': 'A file browser',
    github: 'An app from GitHub',
    php: 'A PHP app',
    socket: 'An app on a socket',
};

// Nothing on its way, and nothing said of what went: every one sent starts from it
const SENT_NONE = {name: '', bytes: 0, busy: false, error: '', said: [], made: false, link: '', other: '', doing: ''};

// The shortest way to a new service, on top of their list: a zip, a folder or one .html page dropped
// on the card (or picked) goes to serviceman under the name of the file, and the card answers with the
// link that opens it. A name serviceman has already is that app's new version, and so is what the
// list hands over for a card of its own (dropped_on, pick_for), whatever the file is called: an app
// that runs from its own folder takes a zip or a folder, and keeps its data/. An app on a socket, one
// from GitHub, a file browser and a PHP file ask more, each on a page of its own
// (/services/new/socket). Simple enough for anybody: drop, then click the link.
//
//     state   the status
//
// Emits: saved, once something of it was written; sending(is), while files are on their way
const service_drop = {
    template: `
<div class="service-drop">
    <div class="card">
        <div class="app-drop" :class="{over: dragging, busy: sending}" role="button" tabindex="0" @click="pick_for(null)" @keyup.enter="pick_for(null)" @dragover.prevent="dragging = true" @dragleave="dragging = false" @drop.prevent="dropped">
            <span class="app-drop-icon"><svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 16V4M7 9l5-5 5 5"/><path d="M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3"/></svg></span>
            <span class="app-drop-text">
                <b>Drop a .zip, a folder, an .html page or a .php file</b>
                <span class="muted">or click to pick one; it answers at an address of its own at once</span>
            </span>
            <span class="app-drop-ways">
                <button type="button" title="The pages of a public repository on GitHub, by its address" @click.stop="click_form('github')"><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 19c-5 1.5-5-2.5-7-3m14 6v-3.87a3.37 3.37 0 0 0-.94-2.61c3.14-.35 6.44-1.54 6.44-7A5.44 5.44 0 0 0 20 4.77 5.07 5.07 0 0 0 19.91 1S18.73.65 16 2.48a13.38 13.38 0 0 0-7 0C6.27.65 5.09 1 5.09 1A5.07 5.07 0 0 0 5 4.77a5.44 5.44 0 0 0-1.5 3.78c0 5.42 3.3 6.61 6.44 7A3.37 3.37 0 0 0 9 18.13V22"/></svg>From GitHub</button>
                <button type="button" :title="socket_way_title" @click.stop="click_form('socket')"><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 3v5M15 3v5M6 8h12v3a6 6 0 0 1-12 0z"/><path d="M12 17v4"/></svg>An app on a socket</button>
                <button type="button" title="serviceman's File Manager over one folder of a machine of yours, opened on it" @click.stop="click_form('file-browser')"><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6.5A1.5 1.5 0 0 1 4.5 5H9l2 2h8.5A1.5 1.5 0 0 1 21 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5z"/></svg>A file browser</button>
            </span>
        </div>
    </div>
    <!-- Outside the card: a click on it bubbles, and the card's own click would take the pick
         for a new app when an app's New version asked for it -->
    <input ref="zip" type="file" accept=".zip,application/zip,.html,.htm,text/html,.php" hidden @change="picked">
    <div v-if="(sent !== null)" class="card app-sent" :class="{bad: (sent.error !== '')}">
        <p v-if="sent.busy" class="muted"><span class="spin"/>{{ sent.name }}: {{ (sent.doing ? sent.doing : 'sending ' + format_bytes(sent.bytes)) }}…</p>
        <template v-else-if="(sent.error !== '')">
            <p class="bad">{{ sent.error }}</p>
            <pre v-if="(sent.said.length > 0)" class="svc-note-lines">{{ sent.said.join('\\n') }}</pre>
        </template>
        <template v-else>
            <p v-if="(sent.socket !== undefined)" class="app-sent-head"><span class="dot"></span><b>{{ sent.name }}</b> is added: it answers once your app listens on its socket</p>
            <p v-else class="app-sent-head"><span class="dot running"></span><b>{{ sent.name }}</b> {{ sent.made ? 'is ready' : 'has its new version' }}</p>
            <p class="app-sent-link"><a :href="sent.link" target="_blank" rel="noopener">{{ sent.link }}</a><a class="button primary" :href="sent.link" target="_blank" rel="noopener">Open</a></p>
            <p v-if="((sent.other !== '') && names_on)" class="muted">and on this computer: <a :href="sent.other" target="_blank" rel="noopener">{{ sent.other }}</a></p>
            <p v-else-if="(sent.other !== '')" class="muted">its name outside, once your tailnet or a machine's door answers it: <code>{{ sent.other }}</code></p>
            <p v-if="(tailnet_of(sent.name) !== '')" class="muted app-sent-tailnet">on every device of your tailnet: <a :href="tailnet_of(sent.name)" target="_blank" rel="noopener">{{ tailnet_of(sent.name) }}</a><span v-if="(https_off !== null)" class="app-http-why"> · http only: {{ https_off.why }}</span></p>
            <template v-if="(sent.socket !== undefined)">
                <p class="app-sent-socket">Set your app to listen on <code>{{ sent.socket }}</code>{{ (sent.remote ? ' on ' + sent.remote : '') }} <button type="button" @click="copy(sent.socket)">{{ (copied === sent.socket ? 'Copied' : 'Copy') }}</button></p>
                <p class="muted">Your app makes that file when it starts listening{{ ((sent.remote || (sent.socket.startsWith(state_folder + '/') === false)) ? '' : '; serviceman has made its folder, in the ' + state_folder + '/ beside its bin/run') }}. Until then the address answers 502.</p>
            </template>
        </template>
    </div>
    <!-- The forms of a new app, here in place of the list -->
    <under-page :at="['new', 'socket']" :name="FORMS.socket">
        <app-socket-add :tiles="tiles" :names="names" :suffix="suffix" :folder="state_folder" @cancel="leave" @made="socket_made"/>
    </under-page>
    <under-page :at="['new', 'file-browser']" :name="FORMS['file-browser']">
        <app-file-browser-add :tiles="tiles" :names="names" :suffix="suffix" @cancel="leave" @made="app_made"/>
    </under-page>
    <under-page :at="['new', 'github']" :name="FORMS.github">
        <app-github-add :names="names" :suffix="suffix" @cancel="leave" @made="app_made"/>
    </under-page>
    <under-page :at="['new', 'php']" :name="FORMS.php">
        <app-php-add :given="php_given" :remotes="state.remotes" :tiles="tiles" :names="names" :suffix="suffix" @cancel="leave" @made="app_made"/>
    </under-page>
</div>
`,
    components: {'app-file-browser-add': app_file_browser_add, 'app-github-add': app_github_add, 'app-php-add': app_php_add, 'app-socket-add': app_socket_add, 'under-page': under_page},
    props: {
        state: {type: Object, required: true},
    },
    emits: ['saved', 'sending'],
    data: function () {
        // sent: the last files given and how that went, SENT_NONE filled in, null before any, with
        // {socket, remote} for an app on a socket; target: the app a pick is for, null for a new
        // one; php_given: the .php file dropped or picked, for its form; copied: the text the last
        // Copy put on the clipboard
        return {FORMS, dragging: false, target: null, sent: null, php_given: null, copied: null};
    },
    computed: {
        // What An app on a socket does, in its title
        socket_way_title: function () {
            return `Its program listens on a socket file, in serviceman's ${this.state_folder}/ folder or on a machine of yours; serviceman gives it an address`;
        },
        sending: function () {
            return (this.sent !== null) && this.sent.busy;
        },
        https_off: function () {
            return https_off_of(this.state);
        },
        names_on: function () {
            return apps_names_on(this.state);
        },
        names: function () {
            return this.state.services.map(v => v.name);
        },
        // Every machine as the forms' tiles
        tiles: function () {
            return machine_tiles(this.state, false);
        },
        suffix: function () {
            return apps_suffix(this.state);
        },
        // What the address names under the list that is no form of a new app; null for nothing amiss
        missing: function () {
            const {at} = page_under;
            return ((at.length === 0) || ((at[0] === 'new') && Object.hasOwn(FORMS, at[1]))) ? null : at;
        },
        // The folder serviceman keeps its own things in, as its owner sees it: data/ under bin/run
        state_folder: function () {
            return (typeof this.state.state_dir !== 'string') ? 'data' : this.state.state_dir.replace(/\/+$/, '').split('/').pop();
        },
    },
    watch: {
        sending: function (is_sending) {
            this.$emit('sending', is_sending);
        },
        missing: {
            immediate: true,
            handler: function (missing) {
                if (missing !== null) {
                    page_under.miss(missing);
                }
            },
        },
    },
    methods: {
        click_form: function (form) {
            page_under.open(['new', form], FORMS[form]);
        },
        leave: function () {
            page_under.leave();
        },
        format_bytes: function (bytes) {
            return format_bytes(bytes);
        },
        copy: async function (text) {
            if (await to_clipboard(text)) {
                this.copied = text;
            }
        },
        // A new app on a socket: the card says where it answers, and the file to set its app to
        socket_made: function (said) {
            this.app_made(said);
            Object.assign(this.sent, {socket: said.service.socket_said, remote: said.remote});
        },
        // A new file browser, a new PHP app or one from GitHub: the card says where it answers, as for
        // every app
        app_made: function (said) {
            this.php_given = null;
            this.sent = Object.assign({}, SENT_NONE, {name: said.name, made: true}, this.links_of(said));
            page_under.leave();
            this.$emit('saved');
        },
        // Where a new app answers, {link, other}: its name under the apps domain where serviceman
        // answers it on the tailnet, on its own port, and the address here beside it; else the
        // address here, and that name beside it
        links_of: function (said) {
            const outside = ((said.public === null) || (said.public === undefined)) ? '' : said.public;
            if (this.names_on && (outside !== '')) {
                const {port} = this.state.listen;
                return {link: `http://${outside}${(port === 80) ? '' : `:${port}`}/`, other: said.address};
            }
            return {link: said.address, other: outside};
        },
        tailnet_of: function (name) {
            return app_tailnet_url(this.state, name);
        },
        dropped: async function (event) {
            this.dragging = false;
            await this.give(await app_files_pick(event.dataTransfer), null);
        },
        // Dropped on a service's own card: its new version, whatever the file is called
        dropped_on: async function (transfer, name) {
            if (this.sending === false) {
                await this.give(await app_files_pick(transfer), name);
            }
        },
        // The picker, for a new app (null) or for a new version of one
        pick_for: function (name) {
            const app = this.state.services.find(v => v.name === name);
            this.target = name;
            this.$refs.zip.accept = ((app !== undefined) && (app.app_folder !== null)) ? '.zip,application/zip' : '.zip,application/zip,.html,.htm,text/html,.php';
            this.$refs.zip.click();
        },
        picked: async function (event) {
            const given = await app_files_pick(event.target);
            event.target.value = '';
            await this.give(given, this.target);
        },
        // Its name is the file's, made one serviceman takes: notes.zip is notes, My Notes/ is my-notes,
        // 2.html is 2. What is no zip, folder or page is said on the card with its own name, and
        // nothing is sent. Given for an app already here (`name`), it goes under that app's name
        // whatever its own.
        give: async function (given, name) {
            if (given === null) {
                return;
            }
            if (given.several !== undefined) {
                this.sent = Object.assign({}, SENT_NONE, {error: `${given.several} things were dropped at once: drop one, a .zip, a folder or an .html page. Files that go together go as their folder.`});
                return;
            }

            // A PHP file is an app run on a machine: its form asks which one
            if ((name === null) && (given.file !== undefined) && RE_PHP.test(given.file.name)) {
                this.php_given = given.file;
                this.click_form('php');
                return;
            }
            const name_now = (name === null) ? app_name_of(name_given(given)) : name;
            const bytes = (given.folder === undefined) ? given.file.size : given.folder.reduce((sum, v) => sum + v.file.size, 0);
            const own = this.state.services.find(v => (v.name === name_now) && (v.app_folder !== null));
            if (own !== undefined) {
                await this.give_own(given, own, bytes);
                return;
            }
            this.sent = Object.assign({}, SENT_NONE, {name: name_now, bytes, busy: true});
            try {
                const said = await app_page_put(name_now, given);
                this.sent = Object.assign({}, SENT_NONE, {name: name_now, bytes, made: said.made}, this.links_of(said));
            }
            catch (error) {
                this.sent = Object.assign({}, SENT_NONE, {name: name_now, bytes, error: error.message});
            }
        },
        // A new version of an app that runs from its own folder: its zip, or its folder zipped
        // here without its data/, goes to serviceman, which puts it in place on its machine,
        // keeps the data/ there, sets it up and starts it; the answer comes once it runs, or once
        // the version before is back, with what the one that failed printed
        give_own: async function (given, app, bytes) {
            const {name} = app;
            this.sent = Object.assign({}, SENT_NONE, {name, bytes, busy: true, doing: `sending ${format_bytes(bytes)}, then putting it in place and starting it`});
            try {
                if ((given.file !== undefined) && file_is_page(given.file)) {
                    throw new Error(`${given.file.name}: ${name} runs from its own folder, so its new version is a .zip of that folder, or the folder itself.`);
                }
                const kept = (given.folder === undefined) ? given : {folder: given.folder.filter(v => v.path.split('/')[1] !== 'data')};
                await app_files_put(`/api/v1/services/${encodeURIComponent(name)}/zip`, kept);
                this.sent = Object.assign({}, SENT_NONE, {name, bytes, link: service_address(app, this.state).url});
            }
            catch (error) {
                this.sent = Object.assign({}, SENT_NONE, {name, bytes, error: error.message, said: error.said || []});
            }
        },
    },
};

// The name of what was given, its ending left out: My Notes of My Notes.zip and of the folder
function name_given(given)
{
    if (given.folder !== undefined) {
        return (given.folder.length === 0) ? '' : given.folder[0].path.split('/')[0];
    }
    return given.file.name.replace(/\.(zip|html?)$/i, '');
}

export default service_drop;
