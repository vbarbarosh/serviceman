import CATEGORIES from './categories.js';
import app_data_tab from './app_data_tab.js';
import app_file_browser_add from './app_file_browser_add.js';
import app_files_pick from './app_files_pick.js';
import app_github_add from './app_github_add.js';
import app_kind_of from './app_kind_of.js';
import app_name_of from './app_name_of.js';
import app_php_add from './app_php_add.js';
import app_settings from './app_settings.js';
import app_socket_add from './app_socket_add.js';
import apps_search from './apps_search.js';
import control_call from './control_call.js';
import data_table from './data_table.js';
import format_bytes from './format_bytes.js';
import https_off_note from './https_off_note.js';
import machine_tiles from './machine_tiles.js';
import name_cell from './name_cell.js';
import name_hue from './name_hue.js';
import page_head from './page_head.js';
import page_under from './page_under.js';
import service_address from './service_address.js';
import service_kind from './service_kind.js';
import state_pill from './state_pill.js';
import tab_ink from './tab_ink.js';
import to_clipboard from './to_clipboard.js';
import under_page from './under_page.js';
import wall_select from './wall_select.js';
import walls_of from './walls_of.js';
import zip_blob from './zip_blob.js';
import zip_entries from './zip_entries.js';

// A page of its own, given as one file: 2.html, notes.htm
const RE_PAGE = /\.html?$/i;
// A PHP app, given as one file, run on a machine: adminer.php
const RE_PHP = /\.php$/i;

// The forms of a new app that ask more than its files, each a page at /apps/new/<its key>
const FORMS = {
    'file-browser': 'A file browser',
    github: 'An app from GitHub',
    php: 'A PHP app',
    socket: 'An app on a socket',
};

// What a cell says of its app's state, in a visitor's words
const STATE_WORDS = {running: 'running', starting: 'starting', stopping: 'stopping', failed: 'failed', lost: 'its machine went', stopped: 'asleep'};

// An app's page here has two tabs: Settings at /apps/<name>, Data at /apps/<name>/data
const APP_TABS = [
    {key: 'settings', label: 'Settings', icon: '<path d="M4 20h4L19.5 8.5a2.1 2.1 0 0 0-3-3L5 17z"/><path d="M13.5 6.5l4 4"/>'},
    {key: 'data', label: 'Data', icon: CATEGORIES.find(v => v.key === 'databases').icon},
];

// The apps as a table: the name, the address, the state
const APP_COLUMNS = [
    {key: 'name', label: 'Name'},
    {key: 'address', label: 'Address', fold: 1, phone: 'row'},
    {key: 'state', label: 'Status', phone: 'state'},
];

// The small apps: the ones of files serviceman serves, the ones that run from a folder of their
// own (bin/run), wherever that is, and the ones whose program listens on a socket file, which
// serviceman passes their requests into; and a card to give it one more: a zip, a folder or one .html
// page dropped on it (or picked) goes to serviceman under the name of the file, and the card
// answers with the link that opens it. A name serviceman has already is that app's new version.
// Simple enough for anybody: drop, then click the link. Each app's cell opens it, takes a new
// version of it dropped on it or picked from it whatever the file is called (an app of its own
// folder takes a zip or a folder, and keeps its data/), and opens its settings, a page of their
// own (/apps/<name>): its name, the wall it is behind, and its public addresses. One behind a wall has
// a lock before its address. An app on a socket, one from GitHub, a file browser and a PHP file ask
// more, each on a page of its own (/apps/new/socket); one from GitHub is taken from there again
// (Update), in place of a version picked. On top, the address of the page of every app, to type in
// a browser here or on a phone of the tailnet, and one list that puts that page and every app, a
// new one too, behind a wall (apps.auth); its last option opens the Authwall page to make one.
const apps_pane = {
    template: `
<section class="apps-pane">
    <page-head category="apps" :count="apps.length">
        <template #acts>
            <button type="button" :aria-expanded="String(every_open)" title="The page of every app, the wall in front of them, their ports on the tailnet" @click="every_open = !every_open"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20h4L19.5 8.5a2.1 2.1 0 0 0-3-3L5 17z"/><path d="M13.5 6.5l4 4"/></svg>Settings</button>
            <button type="button" class="primary" @click="$emit('create')"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>New service</button>
        </template>
    </page-head>
    <https-off-note v-if="https_off_shown" :https_off="https_off"/>
    <section v-if="every_open" class="card apps-every">
        <div class="card-head">
            <h2>Settings of every app</h2>
            <button type="button" class="link" @click="every_open = false">Close</button>
        </div>
        <div class="card-body">
            <div v-if="(page_links.length > 0)" class="app-page">
                <b>Every app on one page:</b>
                <span v-for="link of page_links" :key="link.href" class="app-page-link">
                    <a :href="link.href" target="_blank" rel="noopener" :title="('Type it in a browser ' + link.where + ': a cell for every app, each opening it')">{{ link.text }}</a>
                    <span class="muted">{{ link.where }}</span>
                    <button type="button" @click="copy(link.href)">{{ (copied === link.href ? 'Copied' : 'Copy') }}</button>
                </span>
            </div>
            <div class="apps-wall">
                <label class="apps-wall-label" for="apps-wall-pick">This page and every app:</label>
                <wall-select id="apps-wall-pick" :model-value="wall" :walls="walls" none="open: each app as its own Settings say" label="The wall in front of this page and every app" :disabled="wall_busy" @update:model-value="change_wall_all" @create="$emit('walls')"/>
                <span class="muted">{{ ((wall === '') ? 'an app picks its own wall in its Settings' : 'every visitor signs in first, a new app too; a wall an app picks itself stays its own') }}</span>
            </div>
            <p v-if="(wall_error !== '')" class="bad apps-wall-says">{{ wall_error }}</p>
            <div class="apps-wall">
                <label class="apps-wall-label" for="apps-tailnet-pick">{{ (tailnet_name === null ? 'Each app at its own port:' : 'On the tailnet:') }}</label>
                <select id="apps-tailnet-pick" :value="(tailnet_on ? 'on' : 'off')" :disabled="tailnet_busy" aria-label="Whether every app has a port of its own on the tailnet" @change="change_tailnet($event.target.value === 'on')">
                    <option value="on">on: each app at a port of its own</option>
                    <option value="off">off: by localhost, through a machine's board</option>
                </select>
                <span class="muted">{{ (tailnet_on ? 'every device of the tailnet opens each app by serviceman’s name and its port' : 'no app answers on the tailnet; a machine opens the apps of a board published on it, on Boards') }}</span>
            </div>
            <p v-if="(tailnet_error !== '')" class="bad apps-wall-says">{{ tailnet_error }}</p>
        </div>
    </section>
    <div class="card apps-drop-card">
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
        <p v-else-if="(sent.error !== '')" class="bad">{{ sent.error }}</p>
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
    <section class="card apps-list">
        <div v-if="(apps.length > 0)" class="dt-tools">
            <input ref="search" v-model="query" type="search" placeholder="Find an app; Enter opens it" spellcheck="false" aria-label="Find an app; Enter opens the first" @input="current = 0">
            <span class="dt-chips">
                <button v-for="chip of chips" :key="chip.value" type="button" class="chip" :class="{on: (chip.value === show)}" @click="show = chip.value">
                    <span v-if="(chip.dot !== null)" class="dot" :class="chip.dot"/>
                    {{ chip.label }}
                    <span class="muted">{{ chip.count }}</span>
                </button>
            </span>
            <span class="seg apps-view" role="group" aria-label="How the apps are shown">
                <button type="button" :class="{on: (view_as === 'cards')}" @click="view_as = 'cards'">Cards</button>
                <button type="button" :class="{on: (view_as === 'table')}" @click="view_as = 'table'">Table</button>
            </span>
        </div>
        <p v-if="((apps.length > 0) && (shown.length === 0))" class="muted apps-none">No app has {{ query.trim() }} in its name, kind or address.</p>
        <ul v-if="((shown.length > 0) && (view_as === 'cards'))" class="app-cells">
            <li v-for="(app, index) of shown" :key="app.name" :class="[{over: (over === app.name), current: ((query.trim() !== '') && (index === current))}, ((app_tone(app) === '') ? '' : ('app-' + app_tone(app)))]" @dragover="dragged_over($event, app)" @dragleave="dragged_off($event, app)" @drop="dropped_on($event, app)">
                <a class="app-cell" :href="(link_of(app) || null)" target="_blank" rel="noopener" :title="((app.title || app.name) + ' · ' + host_of(app))">
                    <span class="app-tile" :style="{'--hue': hue_of(app.name)}">{{ letter_of(app) }}</span>
                    <b>{{ app.title || app.name }}</b>
                    <span class="muted app-host"><svg v-if="(app.auth !== null)" class="app-lock" viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.2" role="img" :aria-label="('behind ' + app.auth)"><title>{{ ('Behind ' + app.auth + ': every visitor signs in first') }}</title><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>{{ host_of(app) }}</span>
                    <span v-if="(app.socket !== null)" class="muted app-host app-socket" :title="socket_place(app)">{{ socket_place(app) }}</span>
                    <span v-else class="muted"><span class="dot" :class="app.phase"></span>{{ update_of(app).said || STATE_WORDS[app.phase] || app.phase }}</span>
                </a>
                <a v-if="(tailnet_of(app.name) !== '')" class="app-tailnet" :class="{http: (https_off !== null)}" :href="tailnet_of(app.name)" target="_blank" rel="noopener" :title="tailnet_title(app.name)"><svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><rect x="7" y="2" width="10" height="20" rx="2"/><path d="M11 18h2"/></svg>tailnet :{{ port_of(app.name).port }}<template v-if="(https_off !== null)"> · http</template></a>
                <span v-else-if="((port_of(app.name) !== null) && (port_of(app.name).error !== null))" class="app-tailnet bad" :title="('Port ' + port_of(app.name).port + ' does not listen: ' + port_of(app.name).error + '. Tried again every minute.')">tailnet :{{ port_of(app.name).port }} {{ (/EADDRINUSE/.test(port_of(app.name).error) ? 'taken' : 'closed') }}</span>
                <div class="app-acts">
                    <button v-if="(app.socket !== null)" type="button" :title="('Copy ' + app.socket_said + ', the file its app listens on')" @click="copy(app.socket_said)">{{ (copied === app.socket_said ? 'Copied' : 'Copy socket') }}</button>
                    <button v-else-if="(app.github !== null)" type="button" :disabled="update_of(app).busy" :title="('What is at ' + app.github + ' now, in place of what ' + app.name + ' has')" @click="click_update(app)">Update</button>
                    <button v-else-if="takes_version(app)" type="button" :disabled="sending" :title="version_title(app)" @click="pick_for(app.name)">New version…</button>
                    <button type="button" :title="('The name, the sign-in, the public address and the data of ' + app.name)" @click="click_settings(app)">Settings</button>
                </div>
                <p v-if="(update_of(app).error !== '')" class="bad app-update-error">{{ update_of(app).error }}</p>
            </li>
        </ul>
        <data-table v-if="((shown.length > 0) && (view_as === 'table'))" class="dt-banded" :columns="APP_COLUMNS" :rows="shown" row_key="name" :on_row="click_settings" :row_class="(app => ((app_tone(app) === '') ? [] : ('dt-' + app_tone(app))))">
            <template #cell="{row, column}">
                <name-cell v-if="(column.key === 'name')" :icon="kind_icon(row)" :name="(row.title || row.name)" :line="line_of(row)"/>
                <a v-else-if="(column.key === 'address')" class="dt-address" :href="(link_of(row) || null)" target="_blank" rel="noopener">{{ host_of(row) }}</a>
                <state-pill v-else-if="(column.key === 'state')" :tone="pill_tone(row)" :text="(STATE_WORDS[row.phase] || row.phase)"/>
            </template>
        </data-table>
        <div v-if="(apps.length === 0)" class="dt-empty-big">
            <span class="dt-empty-icon" aria-hidden="true"><svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" v-html="APPS_ICON"/></span>
            <h3>No apps yet</h3>
            <p>Drop a page or a folder above, and it answers at an address of its own at once; any service you make shows up here as a card too.</p>
            <button type="button" class="primary" @click="$emit('create')"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>New service</button>
        </div>
        <div v-if="(apps.length > 0)" class="dt-foot">
            <span class="dt-foot-says">{{ apps.length }} {{ (apps.length === 1) ? 'app' : 'apps' }} · on {{ boards_count }} {{ (boards_count === 1) ? 'board' : 'boards' }}<template v-if="(page_links.length > 0)"> · every app on one page at <a class="dt-address" :href="page_links[0].href" target="_blank" rel="noopener">{{ page_links[0].text }}</a></template></span>
        </div>
    </section>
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
    <!-- An app's own page here: how it stands, its settings and what it is given -->
    <under-page v-if="(settings !== null)" :at="settings_at" :name="((app_tab === 'data') ? 'Data' : app_crumb.name)">
        <div class="item-card dt-page">
            <div class="item-top">
                <h1 class="item-what dt-page-name"><name-cell :icon="kind_icon(settings)" :name="(settings.title || settings.name)" :line="line_of(settings)"/></h1>
                <state-pill :tone="pill_tone(settings)" :text="(STATE_WORDS[settings.phase] || settings.phase)"/>
                <span class="item-acts">
                    <a v-if="(link_of(settings) !== '')" class="button" :href="link_of(settings)" target="_blank" rel="noopener">Open ↗</a>
                    <button type="button" title="Its logs, its files, and every setting it has" @click="$emit('select', settings.name)">Its service page</button>
                </span>
            </div>
            <div class="tabbar">
                <nav class="tabs">
                    <button v-for="item of APP_TABS" :key="item.key" type="button" class="tab" :class="{on: (item.key === app_tab)}" @click="click_tab(item.key)">
                        <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true" v-html="item.icon"/>
                        {{ item.label }}
                    </button>
                    <ink :mark="(settings.name + ':' + app_tab)"/>
                </nav>
            </div>
        </div>
        <!-- What is typed in Settings waits there while Data is looked at -->
        <app-settings v-show="(app_tab === 'settings')" :folder="state_folder" :app="settings" :host="host_of(settings)" :tailnet="tailnet_of(settings.name)" :https_off="https_off" :remotes="state.remotes" :names="names" :walls="walls" @cancel="leave" @saved="settings_saved" @walls="$emit('walls')"/>
        <app-data-tab v-if="(app_tab === 'data')" :key="settings.name" :app="settings" :host="host_of(settings)" @saved="$emit('saved')" @new_database="$emit('new_database', $event)"/>
    </under-page>
</section>
`,
    components: {'app-data-tab': app_data_tab, 'app-file-browser-add': app_file_browser_add, 'app-github-add': app_github_add, 'app-php-add': app_php_add, 'app-settings': app_settings, 'app-socket-add': app_socket_add, 'data-table': data_table, 'https-off-note': https_off_note, ink: tab_ink, 'name-cell': name_cell, 'page-head': page_head, 'state-pill': state_pill, 'under-page': under_page, 'wall-select': wall_select},
    emits: ['create', 'new_database', 'select', 'saved', 'walls'],
    props: {
        state: {type: Object, required: true},
    },
    data: function () {
        // sent: the last zip given, {name, bytes, busy, error, made, link, other}; over: the
        // app a drop is over; target: the app a pick is for, null for a new one
        // php_given: the .php file dropped or picked, for its form; copied: the text the last Copy
        // put on the clipboard
        // updates: how the last Update of each app from GitHub went, by its name, {busy, said, error}
        // wall_busy: the list on top is being saved; wall_error: why its last save was refused;
        // tailnet_busy and tailnet_error the same for the switch under it
        // query: the search box's text; current: the cell among those shown that Enter opens
        // every_open: the card of every app's settings is open; view_as: cards or table; show:
        // the chip picked
        return {every_open: false, view_as: 'cards', show: 'all', APPS_ICON: CATEGORIES.find(v => v.key === 'apps').icon, APP_COLUMNS, APP_TABS, FORMS, dragging: false, over: null, target: null, sent: null, php_given: null, copied: null, updates: new Map(), wall_busy: false, wall_error: '', tailnet_busy: false, tailnet_error: '', query: '', current: 0, STATE_WORDS};
    },
    computed: {
        // What An app on a socket does, in its title
        socket_way_title: function () {
            return `Its program listens on a socket file, in serviceman's ${this.state_folder}/ folder or on a machine of yours; serviceman gives it an address`;
        },
        sending: function () {
            return (this.sent !== null) && this.sent.busy;
        },
        // Why the apps' tailnet links are http, {why, fix, link}, as Health says it; null
        // while they are https or nothing is known
        https_off: function () {
            const tailnet = this.state.tailnet;
            return ((tailnet === undefined) || (tailnet === null) || (tailnet.https_off === undefined)) ? null : tailnet.https_off;
        },
        // Said on top while any app has a tailnet link that opens over http
        https_off_shown: function () {
            return (this.https_off !== null) && this.state.services.some(v => (this.tailnet_of(v.name) !== ''));
        },
        // The app whose page is open, as /apps/<name> says it; null for none
        settings: function () {
            return (page_under.at.length === 0) ? null : (this.apps.find(v => page_under.step_of(v.name) === page_under.at[0]) || null);
        },
        app_tab: function () {
            return (page_under.at[1] === 'data') ? 'data' : 'settings';
        },
        settings_at: function () {
            return (this.app_tab === 'data') ? this.app_crumb.at.concat(['data']) : this.app_crumb.at;
        },
        // The app's own step in the crumbs, {at, name}; null for none open
        app_crumb: function () {
            return (this.settings === null) ? null : {at: [page_under.step_of(this.settings.name)], name: this.settings.title || this.settings.name};
        },
        // What the address names that is no app and no form of a new one; null when nothing is amiss
        missing: function () {
            const [step, form] = page_under.at;
            return ((step === undefined) || (this.settings !== null) || ((step === 'new') && Object.hasOwn(FORMS, form))) ? null : step;
        },
        // Every service: to whoever opens it, an app is an app whatever runs it
        apps: function () {
            return this.state.services.slice().sort((a, b) => (a.title || a.name).localeCompare(b.title || b.name));
        },
        names: function () {
            return this.state.services.map(v => v.name);
        },
        // Every machine as the forms' tiles
        tiles: function () {
            return machine_tiles(this.state, false);
        },
        // What the search box finds, as navplace's does (apps_search): `found` the cells shown,
        // `tops` the first app of every word, which Enter opens with the current one
        searched: function () {
            const items = this.apps.map(v => ({name: v.title || v.name, words: words_of(v), address: this.host_of(v), app: v}));
            const answer = apps_search(items, this.query);
            return {found: answer.found.map(v => v.app), tops: answer.tops.map(v => v.app)};
        },
        // What the search box finds, narrowed to the chip picked
        shown: function () {
            return this.searched.found.filter(v => (this.show === 'all') || (this.show_of(v) === this.show));
        },
        chips: function () {
            return [
                {value: 'all', label: 'All', dot: null, count: this.apps.length},
                {value: 'running', label: 'Running', dot: 'running', count: this.apps.filter(v => this.show_of(v) === 'running').length},
                {value: 'asleep', label: 'Asleep', dot: 'stopped', count: this.apps.filter(v => this.show_of(v) === 'asleep').length},
                {value: 'needs', label: 'Needs you', dot: 'failed', count: this.apps.filter(v => this.show_of(v) === 'needs').length},
            ];
        },
        boards_count: function () {
            return (this.state.boards === undefined) ? 0 : this.state.boards.length;
        },
        // What an app's own name has after it, beside serviceman's own name in its config, as
        // serviceman names a new app (app_files_hosts): localhost for serviceman.localhost,
        // wherever this page was opened from
        suffix: function () {
            const control = this.state.control;
            const host = ((control === undefined) || (control === null) || (typeof control.host !== 'string')) ? 'localhost' : control.host;
            const at = host.indexOf('.');
            return (at === -1) ? host : host.slice(at + 1);
        },
        // The folder serviceman keeps its own things in, as its owner sees it: data/ under bin/run
        state_folder: function () {
            return (typeof this.state.state_dir !== 'string') ? 'data' : this.state.state_dir.replace(/\/+$/, '').split('/').pop();
        },
        domain: function () {
            return ((this.state.apps === undefined) || (this.state.apps === null)) ? null : this.state.apps.domain;
        },
        // The wall Apps puts in front of its page and every app, '' for none
        wall: function () {
            const apps = this.state.apps;
            return ((apps !== undefined) && (apps !== null) && (typeof apps.auth === 'string')) ? apps.auth : '';
        },
        walls: function () {
            return walls_of(this.state);
        },
        // The page of every app, at each name a browser reaches it by (apps_page_of on the
        // server): apps.localhost on this computer, serviceman's own tailnet name on every device
        // of the tailnet, the apps domain where the tailnet answers its names. A name a service
        // has is that service's, and gives no link here.
        // [{href, text, where}]
        // Whether each app has a port of its own on the tailnet: off with "apps": {"ports": null}
        tailnet_on: function () {
            return (this.state.apps.ports !== null);
        },
        tailnet_name: function () {
            return ((this.state.tailnet === undefined) || (this.state.tailnet === null)) ? null : this.state.tailnet.name;
        },
        page_links: function () {
            const port = this.state.listen.port;
            const at = (port === 80) ? '' : `:${port}`;
            const taken = new Set(this.state.services.flatMap(v => v.publish.hosts.map(vv => vv.split('/')[0].toLowerCase())));
            // Off the tailnet, the apps have no page there either (apps_page_of)
            const tailnet = this.tailnet_on ? this.tailnet_name : null;
            const out = [];
            const names = [[`apps.${this.suffix}`, 'on this computer'], [tailnet, 'on every device of your tailnet']];
            if (this.names_on) {
                names.push([this.domain, 'on your tailnet, by its name']);
            }
            for (const [name, where] of names) {
                if ((name !== null) && (taken.has(name.toLowerCase()) === false)) {
                    out.push({href: `http://${name}${at}/`, text: `${name}${at}`, where});
                }
            }
            return out;
        },
        // Whether serviceman answers the apps' names on the tailnet (apps.dns): their names under
        // the domain then open on every device of it, on serviceman's own port
        names_on: function () {
            return (this.domain !== null) && (this.state.apps.dns !== null) && (this.state.apps.dns !== undefined);
        },
    },
    watch: {
        // Its Data is a step under the app: opened by its address alone, the crumbs still go
        // through the app
        app_crumb: {
            immediate: true,
            handler: function (crumb) {
                if (crumb !== null) {
                    page_under.name_set(crumb.at, crumb.name);
                }
            },
        },
        missing: {
            immediate: true,
            handler: function (step, before) {
                if (step !== null) {
                    page_under.miss([step]);
                }
                else if (typeof before === 'string') {
                    page_under.lost = false;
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
        click_settings: function (app) {
            page_under.open([page_under.step_of(app.name)], app.title || app.name);
        },
        click_tab: function (tab) {
            if (tab === 'data') {
                page_under.open(this.app_crumb.at.concat(['data']), 'Data');
                return;
            }
            page_under.open(this.app_crumb.at, this.app_crumb.name);
        },
        // An app from GitHub taken again, as it is there now. How it goes is said on its card, where
        // the button is: a line over the cards would move it from under the pointer
        click_update: async function (app) {
            this.updates.set(app.name, {busy: true, said: 'updating…', error: ''});
            try {
                await control_call(`/api/v1/apps/${encodeURIComponent(app.name)}/github`, 'PUT', {address: app.github});
                this.updates.set(app.name, {busy: false, said: 'updated', error: ''});
            }
            catch (error) {
                this.updates.set(app.name, {busy: false, said: 'not updated', error: error.message});
            }
        },
        // Saved: its page stays, at its new address when its name was changed
        settings_saved: function (name) {
            page_under.rename(name);
            this.$emit('saved');
        },
        // The line under its title: its name, where the title is another
        line_of: function (app) {
            return (app.title && (app.title !== app.name)) ? app.name : '';
        },
        pill_tone: function (app) {
            return {bad: 'bad', warn: 'busy'}[this.app_tone(app)] || ((app.phase === 'running') ? 'run' : 'idle');
        },
        // Which chip an app falls under: running, asleep, or needs you when it broke
        show_of: function (app) {
            if ((app.phase === 'failed') || (app.phase === 'lost')) {
                return 'needs';
            }
            return (app.phase === 'running') ? 'running' : ((app.phase === 'stopped') ? 'asleep' : '');
        },
        // An app's card edged red when it broke, orange while it starts or stops
        app_tone: function (app) {
            if (this.show_of(app) === 'needs') {
                return 'bad';
            }
            return ((app.phase === 'starting') || (app.phase === 'stopping')) ? 'warn' : '';
        },
        kind_icon: function (app) {
            return service_kind(app).icon;
        },
        // A page and an app folder take a new version, a zip or a folder dropped on their card
        takes_version: function (app) {
            return (app.type === 'files') || (app.app_folder !== null);
        },
        dragged_over: function (event, app) {
            if (this.takes_version(app)) {
                event.preventDefault();
                this.over = app.name;
            }
        },
        // The keys the search box takes as navplace's does: a letter typed with no field focused
        // goes to it, and while it finds something ↑ and ↓ move among the cells and Enter opens.
        // A page open under the list, another field, a focused button or link keep their own keys
        keydown_page: function (event) {
            const search = this.$refs.search;
            if (event.isComposing || event.ctrlKey || event.metaKey || event.altKey || (search === undefined) || (search === null)) {
                return;
            }
            if (page_under.at.length > 0) {
                return;
            }
            const focused = document.activeElement;
            const elsewhere = (focused !== search) && (focused !== null) && (focused !== document.body);
            if (elsewhere && (/^(INPUT|TEXTAREA|SELECT|BUTTON|A)$/.test(focused.tagName) || focused.isContentEditable)) {
                return;
            }
            if ((this.query.trim() !== '') && (this.shown.length > 0)) {
                if ((event.key === 'ArrowDown') || (event.key === 'ArrowUp')) {
                    event.preventDefault();
                    this.current = Math.max(0, Math.min(this.shown.length - 1, this.current + ((event.key === 'ArrowDown') ? 1 : -1)));
                    return;
                }
                if (event.key === 'Enter') {
                    event.preventDefault();
                    this.open_found();
                    return;
                }
            }
            // / is the page's own, for its find palette (serviceman.js)
            if ((event.key.length === 1) && (event.key !== '/') && (focused !== search)) {
                search.focus({preventScroll: true});
            }
        },
        // What one Enter opens, each as a click on its cell does: the first app of every word
        // before the last, then the current cell; an app found twice opens once
        open_found: function () {
            const picked = this.shown[Math.min(this.current, this.shown.length - 1)];
            const apps = [...this.searched.tops.slice(0, -1), picked];
            for (const app of new Map(apps.filter(v => (this.link_of(v) !== '')).map(v => [v.name, v])).values()) {
                window.open(this.link_of(app), '_blank', 'noopener');
            }
        },
        format_bytes: function (bytes) {
            return format_bytes(bytes);
        },
        version_title: function (app) {
            if (app.app_folder !== null) {
                return `A new version of ${app.name}: pick its .zip, or drop its zip or its folder on this card; its data/ stays as it is`;
            }
            return `A new version of ${app.name}: pick its .zip or its .html page, or drop a zip, a folder or a page on this card`;
        },
        // An app's socket in the words the ready card says it in: data/sockets/va.sock on
        // serviceman's own side, ~/va.sock on laptop on a machine
        socket_place: function (app) {
            return (app.remotes.length === 0) ? app.socket_said : `${app.socket_said} on ${app.remotes[0]}`;
        },
        copy: async function (text) {
            if (await to_clipboard(text)) {
                this.copied = text;
            }
        },
        // The list on top, saved as it is picked: the page of apps and every app behind a wall, or
        // each app back to its own pick
        // The apps on the tailnet or off it: off, none has a port of its own there, and a machine
        // opens them by localhost through a board published on it
        change_tailnet: async function (on) {
            this.tailnet_busy = true;
            this.tailnet_error = '';
            try {
                const answer = await fetch('/api/v1/apps', {method: 'PUT', body: JSON.stringify({tailnet: on})});
                if (answer.ok === false) {
                    throw new Error((await answer.json().catch(() => ({}))).error || `serviceman answered ${answer.status}`);
                }
                this.$emit('saved');
            }
            catch (error) {
                this.tailnet_error = error.message;
            }
            finally {
                this.tailnet_busy = false;
            }
        },
        change_wall_all: async function (wall) {
            this.wall_busy = true;
            this.wall_error = '';
            try {
                const answer = await fetch('/api/v1/apps', {method: 'PUT', body: JSON.stringify({auth: (wall === '') ? null : wall})});
                if (answer.ok === false) {
                    throw new Error((await answer.json().catch(() => ({}))).error || `serviceman answered ${answer.status}`);
                }
                this.$emit('saved');
            }
            catch (error) {
                this.wall_error = error.message;
            }
            finally {
                this.wall_busy = false;
            }
        },
        // A new app on a socket: the card says where it answers, and the file to set its app to
        socket_made: function (said) {
            const outside = ((said.public === null) || (said.public === undefined)) ? '' : said.public;
            const port = this.state.listen.port;
            const tailnet = (this.names_on && (outside !== '')) ? `http://${outside}${(port === 80) ? '' : ':' + port}/` : '';
            this.sent = {name: said.name, bytes: 0, busy: false, error: '', made: true, link: (tailnet === '') ? said.address : tailnet, other: (tailnet === '') ? outside : said.address, socket: said.service.socket_said, remote: said.remote};
            page_under.leave();
            this.$emit('saved');
        },
        // A new file browser, a new PHP app or one from GitHub: the card says where it answers, as for
        // every app
        app_made: function (said) {
            const outside = ((said.public === null) || (said.public === undefined)) ? '' : said.public;
            const port = this.state.listen.port;
            const tailnet = (this.names_on && (outside !== '')) ? `http://${outside}${(port === 80) ? '' : ':' + port}/` : '';
            this.php_given = null;
            this.sent = {name: said.name, bytes: 0, busy: false, error: '', made: true, link: (tailnet === '') ? said.address : tailnet, other: (tailnet === '') ? outside : said.address};
            page_under.leave();
            this.$emit('saved');
        },
        // How its last Update went, all of it empty before one
        update_of: function (app) {
            return this.updates.get(app.name) || {busy: false, said: '', error: ''};
        },
        // The name it opens on, its path left out
        host_of: function (app) {
            return service_address(app, this.state).host.split('/')[0];
        },
        // An app's own port as serviceman says it (app_ports_here): {port, error}, or null
        port_of: function (name) {
            const ports = this.state.app_ports;
            return ((ports === undefined) || (ports === null) || (ports[name] === undefined)) ? null : ports[name];
        },
        // Its own port on serviceman's tailnet name: every device of the tailnet opens it there,
        // with no name or DNS set up, over https once the port answers it on the tailnet's
        // certificate; '' while it does not listen or the name is not known
        tailnet_of: function (name) {
            const found = this.port_of(name);
            const tailnet = ((this.state.tailnet === undefined) || (this.state.tailnet === null)) ? null : this.state.tailnet.name;
            if ((found === null) || (found.error !== null) || (tailnet === null)) {
                return '';
            }
            return `${(this.state.tailnet.https === true) ? 'https' : 'http'}://${tailnet}:${found.port}/`;
        },
        // The tailnet link's title: where it opens, and why over http where it does
        tailnet_title: function (name) {
            const where = `On every device of your tailnet, nothing to set up: ${this.tailnet_of(name)}`;
            return (this.https_off === null) ? where : `${where}\nhttp only: ${this.https_off.why}. ${this.https_off.fix}`;
        },
        // '' for an app with no address: its cell then is no link
        link_of: function (app) {
            return service_address(app, this.state).url;
        },
        letter_of: function (app) {
            return Array.from(app.title || app.name)[0].toUpperCase();
        },
        hue_of: name_hue,
        dropped: async function (event) {
            this.dragging = false;
            await this.give(await app_files_pick(event.dataTransfer), null);
        },
        // A drop on an app's cell is its new version, whatever the file is called
        dropped_on: async function (event, app) {
            // A card of a kind that takes no new version leaves the drop to the page around it
            if (this.takes_version(app) === false) {
                return;
            }
            event.preventDefault();
            event.stopPropagation();
            this.over = null;
            if (this.sending) {
                return;
            }
            await this.give(await app_files_pick(event.dataTransfer), app.name);
        },
        // A drag that leaves the cell, not one that moves onto a part of it
        dragged_off: function (event, app) {
            if (event.currentTarget.contains(event.relatedTarget) === false) {
                this.over = (this.over === app.name) ? null : this.over;
            }
        },
        // The picker, for a new app (null) or for a new version of one
        pick_for: function (name) {
            const app = this.apps.find(v => v.name === name);
            this.target = name;
            this.$refs.zip.accept = ((app !== undefined) && (app.app_folder !== null)) ? '.zip,application/zip' : '.zip,application/zip,.html,.htm,text/html,.php';
            this.$refs.zip.click();
        },
        picked: async function (event) {
            const given = await app_files_pick(event.target);
            event.target.value = '';
            await this.give(given, this.target);
        },
        // A zip goes as it is, once its list of files reads here; a folder is zipped here first,
        // and so is one page, as the index.html of an app of its own. Its name is the file's, made
        // one serviceman takes: notes.zip is notes, My Notes/ is my-notes, 2.html is 2. What is none
        // of them is said on the card with its own name, and nothing is sent. Given for an app
        // already here (fixed), it goes under that app's name whatever its own.
        give: async function (given, fixed) {
            if (given === null) {
                return;
            }
            if (given.several !== undefined) {
                this.sent = {name: '', bytes: 0, busy: false, error: `${given.several} things were dropped at once: drop one, a .zip, a folder or an .html page. Files that go together go as their folder.`, made: false, link: '', other: ''};
                return;
            }
            const folder = (given.folder !== undefined);

            // A PHP file is an app run on a machine: its form asks which one
            if ((folder === false) && RE_PHP.test(given.file.name) && ((fixed === null) || (fixed === undefined))) {
                this.php_given = given.file;
                this.click_form('php');
                return;
            }
            const page = (folder === false) && RE_PAGE.test(given.file.name);
            const raw = folder ? ((given.folder.length === 0) ? '' : given.folder[0].path.split('/')[0]) : given.file.name.replace(page ? RE_PAGE : /\.zip$/i, '');
            const name = ((fixed === null) || (fixed === undefined)) ? app_name_of(raw) : fixed;
            const bytes = folder ? given.folder.reduce((sum, v) => sum + v.file.size, 0) : given.file.size;
            const own = this.apps.find(v => (v.name === name) && (v.app_folder !== null));
            if (own !== undefined) {
                await this.give_own(given, own, bytes, page);
                return;
            }
            this.sent = {name, bytes, busy: true, error: '', made: false, link: '', other: ''};
            try {
                if (folder && (given.folder.length === 0)) {
                    throw new Error('The folder is empty.');
                }
                const body = await body_of(given, page);
                const answer = await fetch(`/api/v1/apps/${encodeURIComponent(name)}`, {method: 'PUT', body});
                const said = await answer.json().catch(() => ({}));
                if (answer.ok === false) {
                    throw new Error(said.error || `serviceman answered ${answer.status}`);
                }
                // Its tailnet name where serviceman answers it, on serviceman's port; the address
                // here otherwise, its name outside said beside it
                const outside = ((said.public === null) || (said.public === undefined)) ? '' : said.public;
                const port = this.state.listen.port;
                const tailnet = (this.names_on && (outside !== '')) ? `http://${outside}${(port === 80) ? '' : ':' + port}/` : '';
                this.sent = {name, bytes, busy: false, error: '', made: said.made, link: (tailnet === '') ? said.address : tailnet, other: (tailnet === '') ? outside : said.address};
            }
            catch (error) {
                this.sent = {name, bytes, busy: false, error: error.message, made: false, link: '', other: ''};
            }
        },
        // A new version of an app that runs from its own folder: its zip, or its folder zipped
        // here without its data/, goes to serviceman, which puts it in place on its machine,
        // keeps the data/ there, sets it up and starts it; the answer comes once it runs
        give_own: async function (given, app, bytes, page) {
            const name = app.name;
            this.sent = {name, bytes, busy: true, error: '', made: false, link: '', other: '', doing: `sending ${format_bytes(bytes)}, then putting it in place and starting it`};
            try {
                if (page) {
                    throw new Error(`${given.file.name}: ${name} runs from its own folder, so its new version is a .zip of that folder, or the folder itself.`);
                }
                if ((given.folder !== undefined) && (given.folder.length === 0)) {
                    throw new Error('The folder is empty.');
                }
                const body = (given.folder !== undefined) ? zip_blob(given.folder.filter(v => v.path.split('/')[1] !== 'data')) : await body_of(given, false);
                const answer = await fetch(`/api/v1/services/${encodeURIComponent(name)}/zip`, {method: 'PUT', body: await body});
                const said = await answer.json().catch(() => ({}));
                if (answer.ok === false) {
                    throw new Error(said.error || `serviceman answered ${answer.status}`);
                }
                this.sent = {name, bytes, busy: false, error: '', made: false, link: this.link_of(app), other: '', doing: ''};
            }
            catch (error) {
                this.sent = {name, bytes, busy: false, error: error.message, made: false, link: '', other: '', doing: ''};
            }
        },
    },
    mounted: function () {
        document.addEventListener('keydown', this.keydown_page);
        if (this.$refs.search && (page_under.at.length === 0)) {
            this.$refs.search.focus({preventScroll: true});
        }
    },
    unmounted: function () {
        document.removeEventListener('keydown', this.keydown_page);
    },
};

// The words an app is found by besides its name: its kind, and the machine it is on
function words_of(app)
{
    return [app_kind_of(app), app.name, ...app.remotes];
}

// What goes to serviceman: a folder zipped, a page zipped as the index.html of an app of its own,
// and a zip as it is once its list of files reads; one that does not is said with its own name
async function body_of(given, page)
{
    if (given.folder !== undefined) {
        return zip_blob(given.folder);
    }
    if (page) {
        return zip_blob([{path: 'index.html', file: given.file}]);
    }
    try {
        await zip_entries(given.file);
    }
    catch (error) {
        throw new Error(`${given.file.name}: ${error.message}.`);
    }
    return given.file;
}

export default apps_pane;
