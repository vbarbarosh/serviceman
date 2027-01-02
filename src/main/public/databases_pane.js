import browsed_engines from './browsed_engines.js';
import clock_of from './clock_of.js';
import control_call from './control_call.js';
import database_env_given from './database_env_given.js';
import database_give from './database_give.js';
import database_new from './database_new.js';
import database_rows from './database_rows.js';
import database_state from './database_state.js';
import databases_table from './databases_table.js';
import forward_now_said from './forward_now_said.js';
import item_facts from './item_facts.js';
import page_head from './page_head.js';
import page_under from './page_under.js';
import service_dot from './service_dot.js';
import service_kind from './service_kind.js';
import service_state_word from './service_state_word.js';
import state_pill from './state_pill.js';
import to_clipboard from './to_clipboard.js';
import under_page from './under_page.js';
import unread_note from './unread_note.js';

// How often an open pane asks how the servers stand: one coming up says each step within seconds
const REFRESH_MS = 3000;
// What Copy URL's last copy is said by when it was the public port's URL
const PUBLIC = 'the internet';
// What a database's tables are called in its head, where an engine has none
const TABLES_WORDS = {couchdb: 'Users', mongodb: 'Collections'};
// Where each engine keeps its data in its container, the volume serviceman-db-<server> mounted there
const DATA_PATHS = {mongodb: '/data/db', postgresql: '/var/lib/postgresql/data', mysql: '/var/lib/mysql', couchdb: '/opt/couchdb/data'};
// The icons of a database's page, as the design draws them: the inside of a 24x24 stroked svg
const ICONS = {
    size: '<ellipse cx="12" cy="6" rx="8" ry="3"/><path d="M4 6v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"/>',
    tables: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
    users: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.6-6 8-6s8 2 8 6"/>',
    reached: '<circle cx="5.5" cy="12" r="2.5"/><circle cx="18.5" cy="5.5" r="2.5"/><circle cx="18.5" cy="18.5" r="2.5"/><path d="M7.7 10.9l8.6-4.3M7.7 13.1l8.6 4.3"/>',
    given: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><path d="M17.5 14v7M14 17.5h7"/>',
    reach: '<path d="M5 21V4a1 1 0 0 1 1-1h12a1 1 0 0 1 1 1v17"/><path d="M3 21h18"/><circle cx="15" cy="12" r="1"/>',
    server: '<ellipse cx="12" cy="5.5" rx="7.5" ry="2.5"/><path d="M4.5 5.5v13c0 1.4 3.4 2.5 7.5 2.5s7.5-1.1 7.5-2.5v-13"/><path d="M4.5 12c0 1.4 3.4 2.5 7.5 2.5s7.5-1.1 7.5-2.5"/>',
    copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>',
    download: '<path d="M12 4v11M7 11l5 5 5-5"/><path d="M5 20h14"/>',
    close: '<path d="M6 6l12 12M18 6L6 18"/>',
    shield: '<path d="M12 3l8 3v6c0 4.5-3.4 8.3-8 9-4.6-.7-8-4.5-8-9V6z"/><path d="M9 12l2 2 4-4"/>',
};
// An app's state word as its pill's tone
const TONES = {running: 'run', served: 'run', answers: 'run', starting: 'busy', stopping: 'busy', failed: 'bad', lost: 'bad', 'remote offline': 'bad'};

// Databases: every database on the remotes, a row each, in one table: its engine, its remote,
// its size, the apps given it, how it stands. Each lives in a database server serviceman runs
// there, a container always up, its data in a folder kept for it there; a server with no
// database yet, coming up or failed is a row of its own. + New database opens New database; a row
// opens the database's page. An app finds one given it in DATABASE_URL at every start (a
// CouchDB in COUCHDB_URL, a MongoDB in MONGODB_URL), and the passwords stay with serviceman: the
// page sees names, sizes and who uses what, and a database's URL, its password in it, only
// when Copy URL asks for it, straight onto the clipboard.
const databases_pane = {
    template: `
<article id="detail" class="list databases" :class="{form: (place_now.page === 'new')}">
    <unread-note v-if="((place !== null) && ((view === null) || (load_error !== '')))" :trouble="load_error" card @again="read"/>
    <database-new v-if="(place_now.page === 'new')" :view="view" :restore="(place_now.restore || null)" :given="(place_now.given || [])" :remote="(place_now.remote || '')" @close="$emit('place', null)" @made="made" @machine="$emit('machine', $event)"/>
    <template v-else-if="(place_now.page === 'database')">
        <!-- The kit's item head: what it is, how it stands, its engine and where it runs, its
             numbers; what is done to the whole of it is at the foot -->
        <div class="item-card db-head">
            <div class="item-top">
                <span class="item-tile"><svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true" v-html="DATABASE_ICON"/></span>
                <div class="item-what">
                    <div class="item-name">
                        <h1>{{ open_title }}</h1>
                        <state-pill :tone="head_pill.tone" :text="head_pill.text"/>
                        <span v-if="((open_server.phase === 'failed') && open_server.error)" class="item-why bad" :title="open_server.error">{{ open_server.error }}</span>
                    </div>
                    <div class="item-line">
                        <span class="tag">{{ engine_text(open_server) }}</span>
                        <span>{{ (server_only ? 'Server' : open_server.name) }}</span>
                        <button type="button" class="link" @click="$emit('remote', open_server.remote)">{{ open_server.title }}</button>
                    </div>
                </div>
                <item-facts :facts="open_facts"/>
                <div v-if="browse_shown" class="item-acts">
                    <button type="button" :disabled="(browse_why !== '')" :title="browse_why" @click="browse_open"><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9.5h18M9 9.5V20"/></svg>Browse</button>
                </div>
            </div>
        </div>
        <p v-if="(note !== '')" :class="(bad ? 'bad' : 'muted')">{{ note }}</p>
        <!-- A server with no database in it, or none of that name: one card, with its button -->
        <section v-if="server_only" v-show="(none_said !== '')" class="card db-server-empty">
            <div class="db-empty">
                <span class="db-empty-tile"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true" v-html="DATABASE_ICON"/></span>
                <b>{{ none_said }}</b>
                <button type="button" class="primary" @click="new_in_it"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>Database</button>
            </div>
        </section>
        <div v-else class="db-cols">
            <section class="card db-given">
                <div class="card-head">
                    <h2><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true" v-html="ICONS.given"/>Used by</h2>
                    <button v-if="((given_rows.length > 0) && give_able)" type="button" class="link" @click="click_give"><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>App</button>
                </div>
                <template v-if="(given_rows.length > 0)">
                    <table class="db-table">
                        <thead><tr><th>App</th><th class="db-w-env">Env</th><th class="db-w-status">Status</th></tr></thead>
                        <tbody>
                            <tr v-for="row of given_rows" :key="row.name">
                                <td class="db-c-name"><button type="button" class="db-app" @click="$emit('select', row.name)"><span class="db-app-tile"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true" v-html="row.icon"/></span><span><b>{{ row.name }}</b><small>{{ row.line }}</small></span></button></td>
                                <td class="db-c-env"><span class="db-narrow muted">Env </span><span v-for="code of row.codes" :key="code" class="value-line"><code>{{ code }}</code>{{ row.after }}</span></td>
                                <td class="db-c-status"><state-pill :tone="row.tone" :text="row.word"/></td>
                            </tr>
                        </tbody>
                    </table>
                    <p class="db-foot muted">{{ given_foot }}</p>
                </template>
                <div v-else class="db-empty">
                    <span class="db-empty-tile"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true" v-html="ICONS.given"/></span>
                    <b>{{ given_empty.title }}</b>
                    <p v-if="(given_empty.text !== '')" class="muted">{{ given_empty.text }}</p>
                    <button v-if="give_able" type="button" class="primary" @click="click_give"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>App</button>
                </div>
            </section>
            <section class="card db-reach">
                <div class="card-head"><h2><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true" v-html="ICONS.reach"/>Connection</h2></div>
                <dl class="db-reach-rows card-body">
                    <template v-for="row of reach_rows" :key="row.label">
                        <dt>{{ row.label }}</dt>
                        <dd :class="{dim: row.dim}" v-html="row.html"/>
                    </template>
                </dl>
            </section>
        </div>
        <!-- Its port on other remotes and on the internet, and the URL with its password for
             connecting by hand: a line each, how it stands in a pill, its buttons at its right
             (on a phone, a row of their own at its foot) -->
        <section v-if="(open_server.phase === 'up')" class="card db-reached">
            <div class="card-head"><h2><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" v-html="ICONS.reached"/>Access</h2></div>
            <div class="card-body">
            <div class="db-fwds">
                <div v-if="(open_server.port !== null)" class="db-fwd">
                    <b>{{ open_server.title }}</b>
                    <code>127.0.0.1:{{ open_server.port }}</code>
                    <span class="muted">local</span>
                    <span class="db-fwd-acts">
                        <button type="button" :disabled="(copy_why(open_server.remote, null) !== '')" :title="copy_title(open_server.remote, null)" @click="url_copy(open_server.remote)"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" v-html="ICONS.copy"/><span data-words="Copy&nbsp;URL Copied">{{ ((copied === open_server.remote) ? 'Copied' : 'Copy URL') }}</span></button>
                    </span>
                </div>
                <div v-for="item of machine_forwards" :key="item.label" class="db-fwd">
                    <b>{{ machine_title(item.to.remote) }}</b>
                    <code>{{ end_text(item.to) }}</code>
                    <state-pill :tone="forward_pill(item).tone" :text="forward_pill(item).text"/>
                    <span v-if="(forward_pill(item).problem !== null)" class="bad">{{ forward_pill(item).problem }}</span>
                    <span v-if="(item.apps.length > 0)" class="muted"><span v-for="name of item.apps" :key="name" class="value-line">{{ name }}</span></span>
                    <span class="db-fwd-acts">
                        <button v-if="(item.to.socket === null)" type="button" :disabled="(copy_why(item.to.remote, item) !== '')" :title="copy_title(item.to.remote, item)" @click="url_copy(item.to.remote)"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" v-html="ICONS.copy"/><span data-words="Copy&nbsp;URL Copied">{{ ((copied === item.to.remote) ? 'Copied' : 'Copy URL') }}</span></button>
                        <button type="button" class="db-fwd-x" :disabled="busy" :title="drop_title(item)" aria-label="Remove" @click="forward_drop(item)"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" v-html="ICONS.close"/></button>
                    </span>
                </div>
                <div v-if="((public_port !== null) && (opening === null))" class="db-fwd db-fwd-public">
                    <b>Public</b>
                    <code>{{ public_address_text }}:{{ public_port.to.port }}</code>
                    <span class="tag" :class="(public_port.tls ? 'db-tls-on' : 'db-tls-off')">{{ public_port.tls ? 'TLS' : 'no TLS' }}</span>
                    <span class="muted"><span v-if="(public_port.allow.length === 0)">any IP</span><span v-for="address of public_port.allow" :key="address" class="value-line">{{ address }}</span></span>
                    <state-pill :tone="forward_pill(public_port).tone" :text="forward_pill(public_port).text"/>
                    <span v-if="(forward_pill(public_port).problem !== null)" class="bad">{{ forward_pill(public_port).problem }}</span>
                    <span class="db-fwd-acts">
                        <button type="button" :disabled="(public_copy_why !== '')" :title="public_copy_title" @click="url_copy(null)"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" v-html="ICONS.copy"/><span data-words="Copy&nbsp;URL Copied">{{ ((copied === PUBLIC) ? 'Copied' : 'Copy URL') }}</span></button>
                        <a v-if="public_port.tls" class="button" :href="('/api/v1/databases/' + encodeURIComponent(open_server.name) + '/certificate')" :download="(open_server.name + '-ca.pem')" title="CA file (tlsCAFile)"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" v-html="ICONS.download"/>Certificate</a>
                        <button type="button" :disabled="busy" @click="public_change">Change</button>
                        <button type="button" class="db-fwd-x" :disabled="busy" title="Close port" aria-label="Close port" @click="forward_drop(public_port)"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" v-html="ICONS.close"/></button>
                    </span>
                    <p v-if="(public_port.firewall !== null)" class="muted db-fwd-said"><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" v-html="ICONS.shield"/><span>{{ public_port.firewall }}</span></p>
                </div>
                <div v-if="(adding !== null)" class="db-fwd db-fwd-new">
                    <select ref="adding_remote" v-model="adding.remote" aria-label="Remote">
                        <option value="" disabled>Select remote…</option>
                        <option v-for="item of forward_machines" :key="item.remote" :value="item.remote">{{ item.title }}{{ item.online ? '' : ' (offline)' }}</option>
                    </select>
                    <span class="db-fwd-at"><span class="muted">127.0.0.1:</span><input v-model.trim="adding.port" :placeholder="String(engine_port)" inputmode="numeric" spellcheck="false" autocomplete="off" aria-label="Port" @keydown.enter.prevent="forward_save"></span>
                    <span class="db-fwd-acts">
                        <button type="button" class="primary" :disabled="(busy || (adding.remote === ''))" @click="forward_save">Save</button>
                        <button type="button" :disabled="busy" @click="forward_cancel">Cancel</button>
                    </span>
                </div>
                <div v-if="(opening !== null)" class="db-fwd db-fwd-new">
                    <b>Public</b>
                    <span class="db-fwd-at"><span class="muted">{{ public_address_text }}:</span><input ref="opening_port" v-model.trim="opening.port" :placeholder="String(engine_port)" inputmode="numeric" spellcheck="false" autocomplete="off" aria-label="Port" @keydown.enter.prevent="public_save"></span>
                    <label class="db-fwd-check"><input v-model="opening.tls" type="checkbox"> TLS</label>
                    <input v-model.trim="opening.allow" class="db-fwd-allow" placeholder="any IP, or 203.0.113.5, 10.0.0.0/8" spellcheck="false" autocomplete="off" aria-label="Allowed IPs" @keydown.enter.prevent="public_save">
                    <span class="db-fwd-acts">
                        <button type="button" class="primary" :disabled="busy" @click="public_save">Save</button>
                        <button type="button" :disabled="busy" @click="public_cancel">Cancel</button>
                    </span>
                </div>
                <p v-if="(forward_note !== '')" class="bad">{{ forward_note }}</p>
                <span v-if="((adding === null) && (opening === null))" class="db-fwd-adds">
                    <button type="button" class="add" :disabled="(busy || (open_server.phase !== 'up') || (forward_machines.length === 0))" :title="forward_add_title" @click="forward_add"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>Remote</button>
                    <button v-if="((open_server.engine === 'mongodb') && (public_port === null))" type="button" class="add" :disabled="(busy || (open_server.phase !== 'up'))" :title="((open_server.phase === 'up') ? '' : 'Not running')" @click="public_open"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>Public</button>
                </span>
            </div>
            </div>
        </section>
        <!-- In its place while it is not up: coming up step by step, or failed -->
        <div v-else-if="(open_server.phase === 'starting')" class="card db-steps" role="status">
            <div class="card-head"><h2><span class="spin"/>Starting</h2></div>
            <ol class="card-body">
                <li v-for="step of up_steps" :key="step.text" :class="step.state"><span v-if="(step.state === 'now')" class="spin"/><span v-else-if="(step.state === 'done')" class="db-step-mark">✓</span><span v-else class="db-step-mark">·</span>{{ step.text }}</li>
            </ol>
        </div>
        <div v-else-if="(open_server.phase === 'failed')" class="item-note" role="status">
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 4L2.5 20h19z"/><path d="M12 10v4M12 17h.01"/></svg>
            <span><b>Failed to start</b><span>{{ open_server.error || 'No error output' }}</span></span>
            <button type="button" :disabled="(busy || (open_server.online === false))" :title="(open_server.online ? '' : 'Remote offline')" @click="again(open_server)">Start</button>
        </div>
        <section v-if="(others.length > 0)" class="card db-beside">
            <div class="card-head"><h2><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true" v-html="ICONS.server"/>Other databases</h2></div>
            <table class="db-table">
                <thead><tr><th>Database</th><th class="db-num db-w-size">Size</th><th class="db-w-given">Used by</th><th class="db-w-status">Status</th></tr></thead>
                <tbody>
                    <tr v-for="item of others" :key="item.name" class="db-row-go" @click="row_open({server: open_server.name, database: item.name})">
                        <td class="db-c-name"><button type="button" class="db-app" @click.stop="row_open({server: open_server.name, database: item.name})"><span class="db-app-tile"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true" v-html="DATABASE_ICON"/></span><span><b>{{ item.name }}</b></span></button></td>
                        <td class="db-num db-c-size">{{ size_text(item.bytes) }}</td>
                        <td class="db-c-given" :class="{muted: (item.apps.length === 0)}"><span class="db-narrow muted">· </span><template v-if="(item.apps.length === 0)">—</template><span v-for="name of item.apps" :key="name" class="value-line">{{ name }}</span></td>
                        <td class="db-c-status"><state-pill :tone="head_pill.tone" :text="head_pill.text"/></td>
                    </tr>
                </tbody>
            </table>
        </section>
        <!-- Remove at the foot, a strip each: the database with its user, then its server with every
             database in it. Asked in place: what goes, what stays, and its name typed again -->
        <form v-for="item of removes" :key="item.what" class="card db-remove" @submit.prevent="click_remove_yes" @keydown.esc="click_remove_no">
            <b>{{ item.title }}{{ item.asked ? '?' : '' }}</b>
            <span class="muted">{{ item.said }}</span>
            <button v-if="(item.asked === false)" :ref="('remove_' + item.what)" type="button" class="danger" :disabled="((open_server.phase === 'removing') || (open_server.online === false) || ((removing !== null) && removing.busy))" :title="remove_away" @click="click_remove(item.what)">Delete…</button>
            <div v-else class="db-remove-asks">
                <dl class="ask-rows">
                    <template v-for="row of item.rows" :key="row.label"><dt>{{ row.label }}</dt><dd><component :is="(row.code ? 'code' : 'span')" v-for="value of row.values" :key="value" class="value-line">{{ value }}</component></dd></template>
                </dl>
                <label class="db-remove-type"><b>Type {{ item.name }}</b><input ref="remove_name" v-model.trim="removing.typed" :placeholder="item.name" :disabled="removing.busy" spellcheck="false" autocomplete="off" autocapitalize="none" autocorrect="off"></label>
                <p v-if="(removing.error !== '')" class="bad" role="alert">{{ removing.error }}</p>
                <div class="db-remove-acts">
                    <button type="submit" class="danger" data-words="Delete Deleting…" :disabled="((removing.typed !== item.name) || removing.busy || (open_server.online === false))" :title="remove_away">{{ removing.busy ? 'Deleting…' : 'Delete' }}</button>
                    <button type="button" :disabled="removing.busy" @click="click_remove_no">Cancel</button>
                </div>
            </div>
        </form>
    </template>
    <template v-else-if="(place_now.page === 'list')">
        <page-head category="databases" :count="databases_count">
            <template #acts>
                <button type="button" class="primary" @click="$emit('place', {page: 'new'})"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>Database</button>
            </template>
        </page-head>
        <p v-if="(note !== '')" :class="(bad ? 'bad' : 'muted')">{{ note }}</p>
        <databases-table :rows="rows" :known="(view !== null)" :trouble="load_error" empty_title="No databases" @again="read" @open="row_open" @select="$emit('select', $event)">
            <template #empty_act><button type="button" class="primary" @click="$emit('place', {page: 'new'})"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>Database</button></template>
        </databases-table>
    </template>
    <under-page v-if="give_known" :at="['give']" name="Add app" :lost="give_lost" :trouble="give_trouble">
        <database-give :server="open_server" :database="open_database" :engine="engine_text(open_server)" :env="open_env" :services="((state === null) ? [] : state.services)" @cancel="give_leave" @changed="give_changed" @given="given"/>
    </under-page>
</article>
`,
    components: {
        'database-give': database_give,
        'database-new': database_new,
        'databases-table': databases_table,
        'item-facts': item_facts,
        'page-head': page_head,
        'state-pill': state_pill,
        'under-page': under_page,
        'unread-note': unread_note,
    },
    // place: what is open, null for the table; {page: 'new', restore, given, remote} for New
    // database; {page: 'database', server, database} for a database's page, database '' for a
    // server with none
    // state: the status the page reads, for each app's kind, remote and how it stands
    props: {
        place: {type: Object, default: null},
        state: {type: Object, default: null},
    },
    emits: ['changed', 'machine', 'place', 'remote', 'select'],
    data: function () {
        // removing: Remove asked at the foot of a database's page, {what, typed, busy, error}: what,
        // 'database' or 'server', with its name typed again; adding: a remote its port
        // is brought to, being picked, {remote, port}; opening: its public port being opened or
        // changed, {port, tls, allow}, allow as typed; forward_note what a write of them, or a
        // Copy URL, said; copied: the remote whose URL Copy URL put on the clipboard last, PUBLIC
        // for its public port's; list_top: how far the table was scrolled when it was left
        return {PUBLIC, ICONS, DATABASE_ICON: database_rows.DATABASE_ICON, view: null, load_error: '', removing: null, adding: null, opening: null, forward_note: '', copied: '', busy: false, note: '', bad: false, timer: null, list_top: 0};
    },
    computed: {
        // The page open: a database that is not there any more shows the table; a page of one
        // waits until the databases are read
        place_now: function () {
            if (this.place === null) {
                return {page: 'list'};
            }
            if (this.view === null) {
                return {page: 'unread'};
            }
            if ((this.place.page === 'database') && (this.open_server === null)) {
                return {page: 'list'};
            }
            return this.place;
        },
        servers: function () {
            return (this.view === null) ? [] : this.view.servers;
        },
        // A row per database, and one for each server with none to show
        rows: function () {
            return (this.view === null) ? [] : database_rows(this.servers, this.view.engines);
        },
        databases_count: function () {
            return (this.view === null) ? null : String(this.rows.filter(v => v.database !== '').length);
        },
        open_server: function () {
            if ((this.place === null) || (this.place.page !== 'database')) {
                return null;
            }
            return this.servers.find(v => v.name === this.place.server) || null;
        },
        open_database: function () {
            if (this.open_server === null) {
                return null;
            }
            return this.open_server.databases.find(v => v.name === this.place.database) || null;
        },
        open_title: function () {
            return (this.open_database === null) ? this.open_server.name : this.open_database.name;
        },
        // The databases beside it in its server
        others: function () {
            return this.open_server.databases.filter(v => v !== this.open_database);
        },
        // What its tiles said, in its head: its size, its tables (a CouchDB's users, a MongoDB's
        // collections), and where it is reached from; its server is named in the line beside its
        // engine
        // A server up with no database in it yet: its page is the server's
        server_only: function () {
            return (this.open_database === null) && (this.open_server.phase === 'up') && (this.open_server.online !== false);
        },
        // What its page says in a database's place: none in it, or none of the name asked; '' at the
        // server's own address once it has some, which are listed under it
        none_said: function () {
            if (this.open_server.databases.length === 0) {
                return 'No databases';
            }
            return (this.place.database === '') ? '' : `Not found: ${this.place.database}`;
        },
        // Browse, the database's data, read and changed as its own user: a MongoDB's, a
        // PostgreSQL's or a MySQL's, and one serviceman made, which has that user
        browse_shown: function () {
            return browsed_engines.includes(this.open_server.engine) && (this.open_database !== null) && (typeof this.open_database.user === 'string');
        },
        // Why Browse cannot open it now; '' when it can
        browse_why: function () {
            if (this.open_server.online === false) {
                return 'Remote offline';
            }
            return (this.open_server.phase === 'up') ? '' : 'Not running';
        },
        open_facts: function () {
            const server = this.open_server;
            const database = this.open_database;
            const couch = (server.engine === 'couchdb');
            const out = [];
            if (this.server_only) {
                out.push({label: 'Databases', icon: ICONS.size, value: String(server.databases.length), small: '', share: null, title: ''});
                out.push(this.reached_fact);
                return out;
            }
            // Its remote away: the numbers as last read, dimmed, with when
            const read = ((server.online === false) && (server.read_at !== null) && (server.read_at !== undefined)) ? `at ${clock_of(server.read_at)}` : '';
            const dim = (server.online === false);
            out.push({label: 'Size', icon: ICONS.size, value: (database === null) ? '—' : database_rows.size(database.bytes), small: read, under: true, share: null, dim, title: ''});
            out.push({label: TABLES_WORDS[server.engine] || 'Tables', icon: couch ? ICONS.users : ICONS.tables, value: (database === null) ? '—' : String(database.tables), small: read, under: true, share: null, dim, title: ''});
            out.push(this.reached_fact);
            return out;
        },
        // Where it is reached from, short, as a phone has room for: in its title an address a
        // line, as its card has them
        reached_fact: function () {
            const server = this.open_server;
            const others = [...new Set(this.machine_forwards.map(v => this.machine_title(v.to.remote)))];
            const value = (others.length === 0) ? 'local' : `${others.length + 1} remotes`;
            const own = (server.port === null) ? [] : [`${server.title}: 127.0.0.1:${server.port}`];
            const brought = this.machine_forwards.map(v => `${this.machine_title(v.to.remote)}: ${this.end_text(v.to)}`);
            const opened = (this.public_port === null) ? [] : [`Public: ${this.public_address_text}:${this.public_port.to.port}`];
            return {label: 'Access', icon: ICONS.reached, value: (this.public_port === null) ? value : 'public', small: (server.port === null) ? '' : `127.0.0.1:${server.port}`, under: true, share: null, mono: true, title: own.concat(brought, opened).join('\n')};
        },
        // The remotes its port may be brought to: every one but its own, where it is already
        forward_machines: function () {
            return this.view.machines.filter(v => v.remote !== this.open_server.remote);
        },
        forward_add_title: function () {
            if (this.open_server.phase !== 'up') {
                return 'Not running';
            }
            return (this.forward_machines.length === 0) ? 'No other remotes' : '';
        },
        // The head's pill: how the server stands, its remote away above all
        head_pill: function () {
            const said = database_state(this.open_server);
            return {tone: {running: 'run', failed: 'bad', starting: 'busy', stopping: 'busy'}[said.dot] || 'idle', text: said.word};
        },
        // Coming up, step by step: the one said now turning, those before it done
        up_steps: function () {
            const server = this.open_server;
            const engine = this.view.engines.find(v => v.value === server.engine);
            const sample = ((engine === undefined) || (server.sample === '')) ? undefined : engine.samples.find(v => v.value === server.sample);
            const steps = ['Pulling image', 'Creating container', `Waiting for ${(engine === undefined) ? server.engine : engine.label}`];
            if (sample !== undefined) {
                steps.push(`Downloading ${sample.label}`, `Loading ${sample.label}`);
            }

            // Each step begins with the word serviceman says it by: "pulling postgres:17"
            const word = (server.said || '').split(' ')[0];
            const now = steps.findIndex(v => (v.split(' ')[0].toLowerCase() === word));
            return steps.map((v, i) => ({text: v, state: (i < now) ? 'done' : ((i === now) ? 'now' : 'next')}));
        },
        // The apps given it, each with its kind, its remote and how it stands, as the status says
        given_rows: function () {
            if (this.open_database === null) {
                return [];
            }
            const services = (this.state === null) ? [] : this.state.services;
            const remotes = (this.state === null) ? [] : this.state.remotes;
            const envs = this.open_database.envs;
            const offline = (this.open_server.online === false);
            const couch = (this.open_server.engine === 'couchdb');
            // A CouchDB's admin comes with its secret; an app whose store for each user it is
            // finds it at /_couch, on its own address
            const given = this.open_database.apps.map(v => ({name: v, codes: couch ? [envs[v], secret_of(envs[v])] : [envs[v]], after: ''}));
            const stores = (this.open_server.stores || []).filter(v => given.some(vv => vv.name === v) === false).map(v => ({name: v, codes: ['/_couch'], after: ' per user'}));
            return given.concat(stores).map(function (row) {
                const service = services.find(v => v.name === row.name);
                if (service === undefined) {
                    return Object.assign(row, {icon: ICONS.given, line: '', word: 'missing', tone: 'bad'});
                }
                const kind = service_kind(service);
                const machine = ((service.remotes === undefined) || (service.remotes.length === 0)) ? 'serviceman' : service.remotes[0];
                const word = offline ? 'remote offline' : service_state_word(service, remotes);
                return Object.assign(row, {icon: kind.icon, line: `${kind.word} · ${machine}`, word, tone: (service_dot(service, remotes) === 'failed') ? 'bad' : (TONES[word] || 'idle')});
            });
        },
        given_foot: function () {
            const count = this.given_rows.length;
            return (count === 1) ? '1 app' : `${count} apps`;
        },
        // What Used by says with no app, and why none can be added
        given_empty: function () {
            const server = this.open_server;
            if ((server.phase === 'starting') || (server.phase === 'failed')) {
                return {title: 'Not running', text: ''};
            }
            if (this.open_database === null) {
                return {title: 'No databases', text: ''};
            }
            if (this.open_database.user === null) {
                return {title: 'Cannot add apps', text: 'Created outside serviceman: no user'};
            }
            return {title: 'No apps', text: ''};
        },
        give_able: function () {
            return (this.open_server.phase === 'up') && (this.open_server.online !== false) && (this.open_database !== null) && (this.open_database.user !== null);
        },
        // Whether it is known that the apps to give it to can be shown, or why not: a database is
        // open, and the databases are read, or could not be
        give_known: function () {
            return (this.place !== null) && (this.place.page === 'database') && ((this.view !== null) || (this.load_error !== ''));
        },
        // The databases are read, and there is none of that name to give
        give_gone: function () {
            return (this.view !== null) && ((this.open_server === null) || this.server_only);
        },
        // Nothing to give there, and nothing wrong: none of that name, one with no user of its
        // own, or its server still coming up
        give_lost: function () {
            return this.give_gone || ((this.view !== null) && (this.give_trouble !== '') && (this.open_server.online !== false) && (this.open_server.phase !== 'failed'));
        },
        // Why the apps to give it to cannot be shown now, or '': none of that name, one with no
        // user of its own, its server coming up, failed or away, or the databases not read
        give_trouble: function () {
            if (this.view === null) {
                return this.load_error;
            }
            if (this.give_gone) {
                return `No ${this.place.database} in ${this.place.server}`;
            }
            if ((this.open_database !== null) && (this.open_database.user !== null)) {
                return '';
            }
            if (this.open_server.online === false) {
                return 'Remote offline';
            }
            return [this.given_empty.title, this.given_empty.text].filter(v => (v !== '')).join('. ');
        },
        open_env: function () {
            return database_env_given(this.open_server.engine);
        },
        open_user: function () {
            return ((this.open_database === null) || (this.open_database.user === null)) ? '' : this.open_database.user;
        },
        // How an app reaches it, a row each: its variables, its user and what it may do, its
        // password, which the page never has, its URL from a container and from its remote (the
        // password as dots, a break only after @ and before /<database>), its volume
        reach_rows: function () {
            const server = this.open_server;
            const database = this.open_database;
            const engine = this.view.engines.find(v => v.value === server.engine);
            const scheme = (engine === undefined) ? server.engine : engine.scheme;
            const couch = (server.engine === 'couchdb');
            const user = (this.open_user === '') ? '…' : this.open_user;
            const tail = (couch || (database === null)) ? '' : `<wbr><span class="db-nw">/${esc(database.name)}</span>`;
            function url(host) {
                return `<span class="db-nw">${esc(scheme)}://${esc(user)}:${'•'.repeat(8)}@</span><wbr><span class="db-nw">${host}</span>${tail}`;
            }
            const envs = couch ? [this.open_env, secret_of(this.open_env)] : [this.open_env];
            const out = [{label: 'Env', html: envs.map(v => `<span class="value-line"><code>${esc(v)}</code></span>`).join(''), dim: false}];
            if (this.open_user === '') {
                out.push({label: 'User', html: 'none', dim: true});
            }
            else {
                out.push({label: 'User', html: `<code>${esc(this.open_user)}</code>`, dim: false});
                out.push({label: 'Scope', html: couch ? 'all databases' : 'this database', dim: false});
                out.push({label: 'Password', html: 'set by serviceman', dim: true});
            }
            if (engine !== undefined) {
                out.push({label: 'Container URL', html: `<code>${url(`serviceman-db-${esc(server.name)}:${engine.port}`)}</code>`, dim: false});
            }
            out.push({label: 'Remote URL', html: (server.port === null) ? 'not running' : `<code>${url(`127.0.0.1:${server.port}`)}</code>`, dim: (server.port === null)});
            out.push({label: 'Volume', html: `<code>serviceman-db-${esc(server.name)}</code>`, dim: false});
            if (DATA_PATHS[server.engine] !== undefined) {
                out.push({label: 'Mount path', html: `<code>${DATA_PATHS[server.engine]}</code>`, dim: false});
            }
            return out;
        },
        // What can be removed here, a strip each at the page's foot: the database open, with its
        // user, then its server, with every database in it. A CouchDB's one row is its admin, which
        // goes with its server alone; one that is not up, or has no database, is removed whole too
        removes: function () {
            const server = this.open_server;
            const asked = (this.removing === null) ? '' : this.removing.what;
            const out = [];
            if ((this.open_database !== null) && (server.engine !== 'couchdb')) {
                const name = this.open_database.name;
                out.push({what: 'database', name, title: `Delete ${name}`, said: 'All data is deleted. No backup', rows: this.drop_rows, asked: (asked === 'database')});
            }
            const said = (this.server_only && (server.databases.length === 0)) ? 'The container and its volume are deleted' : 'All data is deleted. No backup';
            out.push({what: 'server', name: server.name, title: `Delete server ${server.name}`, said, rows: this.remove_rows, asked: (asked === 'server')});
            return out;
        },
        // What goes with the database and what stays, a row each, as Delete asks: {label, values,
        // code}, a value a line, code for a name of docker's or the engine's
        drop_rows: function () {
            const database = this.open_database;
            const out = [{label: 'Data', values: [database_rows.size(database.bytes)], code: false}];
            if (database.user !== null) {
                out.push({label: 'User', values: [database.user], code: true});
            }
            out.push(...apps_left(database.apps));
            out.push({label: 'Kept', values: [`server ${this.open_server.name}`].concat(this.others.map(v => v.name)), code: false});
            return out;
        },
        // Why it cannot be removed now, or null
        remove_away: function () {
            return (this.open_server.online === false) ? 'Remote offline' : null;
        },
        // What goes with the server, a row each, as Delete asks. A CouchDB's stores are data of
        // the apps they are of, as its databases are
        remove_rows: function () {
            const server = this.open_server;
            const names = server.databases.map(v => v.name);
            const apps = [...new Set(server.databases.flatMap(v => v.apps).concat(server.stores || []))];
            const rows = [
                {label: 'Container', values: [`serviceman-db-${server.name}`], code: true},
                {label: 'Volume', values: [`serviceman-db-${server.name}`], code: true},
            ];
            if (names.length > 0) {
                rows.push({label: 'Data', values: [database_rows.size(server.databases.reduce((sum, v) => sum + v.bytes, 0))], code: false});
            }
            if ((names.length > 0) && (server.engine !== 'couchdb')) {
                rows.push({label: 'Databases', values: names, code: false});
            }
            return rows.concat(apps_left(apps));
        },
        // Its port brought to other remotes, and its public port, apart
        machine_forwards: function () {
            return this.open_server.forwards.filter(v => v.to.host === null);
        },
        public_port: function () {
            return this.open_server.forwards.find(v => v.to.host !== null) || null;
        },
        public_address_text: function () {
            const address = (this.public_port === null) ? null : this.public_port.address;
            return address || 'public IP';
        },
        // Why Copy URL cannot give the URL through its public port, or ''
        public_copy_why: function () {
            const why = this.copy_why(this.open_server.remote, this.public_port);
            if (why !== '') {
                return why;
            }
            return (this.public_port.address === null) ? 'No public IP' : '';
        },
        public_copy_title: function () {
            return this.public_copy_why || 'Includes the password';
        },
        // Where it is reached at on its remote, the port it shows up at on others by default
        engine_port: function () {
            const engine = this.view.engines.find(v => v.value === this.open_server.engine);
            return (engine === undefined) ? '' : engine.port;
        },
    },
    watch: {
        // One box holds the table, a server's page and a database's: each begins at its top, and
        // the table is come back to where it was left
        place: function (place, before) {
            if (before === null) {
                this.list_top = this.$el.scrollTop;
            }
            const top = (place === null) ? this.list_top : 0;
            this.$nextTick(() => Object.assign(this.$el, {scrollTop: top}));
            this.removing = null;
            this.adding = null;
            this.opening = null;
            this.forward_note = '';
            this.copied = '';
            this.note = '';
        },
    },
    mounted: function () {
        this.read();
        this.timer = setInterval(this.read, REFRESH_MS);
    },
    unmounted: function () {
        clearInterval(this.timer);
    },
    methods: {
        read: async function () {
            try {
                this.view = await control_call('/api/v1/databases', 'GET');
                this.load_error = '';
            }
            catch (error) {
                this.load_error = `Failed to load databases: ${error.message}`;
            }
        },
        row_open: function (row) {
            this.$emit('place', {page: 'database', server: row.server, database: row.database});
        },
        browse_open: function () {
            this.$emit('place', {page: 'browse', server: this.open_server.name, database: this.open_database.name, collection: ''});
        },
        // Made: its page, and what was made said on it
        made: async function (made) {
            await this.read();
            this.$emit('changed');
            this.$emit('place', {page: 'database', server: made.server, database: made.database});
            await this.$nextTick();
            this.note = (made.given.length === 0) ? `${made.database} created` : `${made.database} created. Restart to apply: ${made.given.join(', ')}`;
            this.bad = false;
        },
        // A server that failed, brought up again where it was: its volume keeps the data it
        // had, and serviceman the password that data was made with
        again: async function (server) {
            this.busy = true;
            this.note = '';
            try {
                const answer = await fetch('/api/v1/databases', {method: 'POST', body: JSON.stringify({name: server.name, engine: server.engine, version: server.version, remote: server.remote, sample: server.sample})});
                if (answer.ok === false) {
                    throw new Error((await answer.json().catch(() => ({}))).error || `HTTP ${answer.status}`);
                }
                await this.read();
            }
            catch (error) {
                this.note = error.message;
                this.bad = true;
            }
            finally {
                this.busy = false;
            }
        },
        // New database, its engine, version and remote those of this server
        new_in_it: function () {
            const server = this.open_server;
            this.$emit('place', {page: 'new', restore: {model: {engine: server.engine, version: server.version, remote: server.remote}, step: 0, mode: 'steps'}});
        },
        click_give: function () {
            page_under.open(['give'], 'Add app');
        },
        give_leave: function () {
            page_under.leave();
        },
        // Some of the apps ticked have it: the page shows them so
        give_changed: async function () {
            await this.read();
            this.$emit('changed');
        },
        // All of them have it: back on its page, which says so
        given: async function (said) {
            page_under.leave();
            await this.give_changed();
            this.note = said;
            this.bad = false;
        },
        size_text: function (bytes) {
            return database_rows.size(bytes);
        },
        // Asked where it is: the card opens whole in view, the keys in the box of the name, and
        // Cancel gives them back to the button
        click_remove: function (what) {
            this.removing = {what, typed: '', busy: false, error: ''};
            this.remove_show();
        },
        remove_show: async function () {
            await this.$nextTick();
            for (const input of (this.$refs.remove_name || [])) {
                input.focus({preventScroll: true});
                input.closest('form').scrollIntoView({block: 'nearest'});
            }
        },
        click_remove_no: async function () {
            if ((this.removing === null) || this.removing.busy) {
                return;
            }
            const ref = `remove_${this.removing.what}`;
            this.removing = null;
            await this.$nextTick();
            for (const button of (this.$refs[ref] || [])) {
                button.focus({preventScroll: true});
            }
        },
        click_remove_yes: async function () {
            const removing = this.removing;
            const item = this.removes.find(v => v.asked);
            if ((item === undefined) || (removing.typed !== item.name) || removing.busy) {
                return;
            }
            const server = this.open_server.name;
            const dropped = (item.what === 'database');
            const path = `/api/v1/databases/${encodeURIComponent(server)}`;
            removing.busy = true;
            removing.error = '';
            try {
                const answer = await fetch(dropped ? `${path}/databases/${encodeURIComponent(item.name)}` : path, {method: 'DELETE'});
                if (answer.ok === false) {
                    throw new Error((await answer.json().catch(() => ({}))).error || `HTTP ${answer.status}`);
                }
                await this.read();
                this.$emit('changed');
                this.$emit('place', null);
                await this.$nextTick();
                this.note = `${item.name} deleted`;
                this.bad = false;
            }
            catch (error) {
                removing.busy = false;
                removing.error = error.message;
                this.remove_show();
            }
        },
        forward_add: function () {
            const first = this.forward_machines.find(v => this.open_server.forwards.some(vv => vv.to.remote === v.remote) === false);
            this.adding = {remote: (first === undefined) ? '' : first.remote, port: ''};
            this.forward_note = '';
            this.$nextTick(() => this.$refs.adding_remote.focus());
        },
        forward_cancel: function () {
            this.adding = null;
            this.forward_note = '';
        },
        // The forwards it has, and one more where it was picked, the port its engine listens on
        // when none is typed
        forward_save: async function () {
            if ((this.adding === null) || (this.adding.remote === '') || this.busy) {
                return;
            }
            const port = (this.adding.port === '') ? String(this.engine_port) : this.adding.port;
            if ((/^\d{1,5}$/.test(port) === false) || (Number(port) < 1) || (Number(port) > 65535)) {
                this.forward_note = 'Port: 1–65535';
                return;
            }
            const ends = this.open_server.forwards.map(item_of).concat([{to: {remote: this.adding.remote, port: Number(port)}}]);
            if (await this.forwards_write(ends)) {
                this.adding = null;
            }
        },
        public_open: function () {
            this.opening = {port: '', tls: true, allow: ''};
            this.forward_note = '';
            this.$nextTick(() => this.$refs.opening_port.focus());
        },
        public_change: function () {
            this.opening = {port: String(this.public_port.to.port), tls: this.public_port.tls, allow: this.public_port.allow.join(', ')};
            this.forward_note = '';
            this.$nextTick(() => this.$refs.opening_port.focus());
        },
        public_cancel: function () {
            this.opening = null;
            this.forward_note = '';
        },
        // Its forwards to other remotes as they are, and its public port as typed: the port its
        // engine listens on when none is, everyone let in when no address is
        public_save: async function () {
            if ((this.opening === null) || this.busy) {
                return;
            }
            const port = (this.opening.port === '') ? String(this.engine_port) : this.opening.port;
            if ((/^\d{1,5}$/.test(port) === false) || (Number(port) < 1) || (Number(port) > 65535)) {
                this.forward_note = 'Port: 1–65535';
                return;
            }
            const allow = this.opening.allow.split(/[\s,]+/).filter(v => v !== '');
            const ends = this.machine_forwards.map(item_of).concat([{to: {remote: this.open_server.remote, port: Number(port), host: '0.0.0.0'}, tls: this.opening.tls, allow}]);
            if (await this.forwards_write(ends)) {
                this.opening = null;
            }
        },
        // Why Copy URL cannot give the URL a program on that remote reaches it at, or ''
        copy_why: function (remote, forward) {
            if (this.open_server.phase !== 'up') {
                return 'Not running';
            }
            if (this.open_database === null) {
                return 'No databases';
            }
            if (this.open_database.user === null) {
                return 'Created outside serviceman: no user';
            }
            if ((forward !== null) && forward.off) {
                return 'Forward disabled';
            }
            return '';
        },
        // Copy URL puts the password on the clipboard: serviceman says it when it is clicked, and
        // the page keeps it nowhere
        copy_title: function (remote, forward) {
            return this.copy_why(remote, forward) || 'Includes the password';
        },
        // remote null: through its public port
        url_copy: async function (remote) {
            this.forward_note = '';
            try {
                const query = new URLSearchParams((remote === null) ? {database: this.open_database.name, public: '1'} : {database: this.open_database.name, remote});
                const answer = await fetch(`/api/v1/databases/${encodeURIComponent(this.open_server.name)}/url?${query}`, {cache: 'no-store'});
                const said = await answer.json().catch(() => ({}));
                if (answer.ok === false) {
                    throw new Error(said.error || `HTTP ${answer.status}`);
                }
                if (await to_clipboard(said.url) === false) {
                    throw new Error('Copy failed');
                }
                this.copied = (remote === null) ? PUBLIC : remote;
            }
            catch (error) {
                this.forward_note = error.message;
            }
        },
        // A forward's state as its line's pill says it: its tone, its word or two, and what
        // stands in its way in full where the word does not say it all, or null
        forward_pill: function (forward) {
            const said = forward_now_said(forward);
            return {tone: {running: 'run', starting: 'busy', failed: 'bad'}[said.dot] || 'idle', text: said.word, problem: said.problem};
        },
        drop_title: function (item) {
            return (item.apps.length === 0) ? 'Remove' : `Next start fails: ${item.apps.join(', ')}`;
        },
        forward_drop: async function (item) {
            await this.forwards_write(this.open_server.forwards.filter(v => v !== item).map(item_of));
        },
        // Where its port shows up, the whole list, each {to, tls, allow}: what serviceman answers
        // is the page now
        forwards_write: async function (ends) {
            this.busy = true;
            this.forward_note = '';
            try {
                const answer = await fetch(`/api/v1/databases/${encodeURIComponent(this.open_server.name)}/forwards`, {method: 'PUT', body: JSON.stringify({forwards: ends})});
                const said = await answer.json().catch(() => ({}));
                if (answer.ok === false) {
                    throw new Error(said.error || `HTTP ${answer.status}`);
                }
                this.view = said;
                return true;
            }
            catch (error) {
                this.forward_note = error.message;
                return false;
            }
            finally {
                this.busy = false;
            }
        },
        machine_title: function (name) {
            const found = this.view.machines.find(v => v.remote === name);
            return (found === undefined) ? (name || 'serviceman host') : found.title;
        },
        // A forward's end as its line shows it: a port on that remote's loopback, or a socket
        end_text: function (to) {
            return (to.socket === null) ? `127.0.0.1:${to.port}` : to.socket;
        },
        colour_of: function (server) {
            return database_rows.ENGINE_COLOURS[server.engine] || 'currentColor';
        },
        engine_text: function (server) {
            return database_rows.engine_text(server, this.view.engines);
        },
        state_of: function (server) {
            return database_state(server);
        },
    },
};

// The variable a CouchDB's secret comes in, beside its URL's (database_env.js says it the same)
function secret_of(env)
{
    return (/_URL(_\d+)?$/.test(env)) ? env.replace(/_URL(_\d+)?$/, '_SECRET$1') : `${env}_SECRET`;
}

// The apps that lose it, as Delete's rows have them: an app a line, and what each one meets
function apps_left(apps)
{
    const used = {label: 'Used by', values: (apps.length === 0) ? ['none'] : apps, code: false};
    return (apps.length === 0) ? [used] : [used, {label: 'Next start', values: ['no database'], code: false}];
}

// Text as HTML: what a database's page writes with v-html, a name from a row, never trusted as markup
function esc(text)
{
    return String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

// A forward as the page writes it back, {to, tls, allow}, from the one the answer shows: its end
// as the config writes it, and a public port's TLS and who it lets in
function item_of(forward)
{
    const to = forward.to;
    const place = to.here ? {here: true} : {remote: to.remote};
    const end = Object.assign(place, (to.socket === null) ? {port: to.port} : {socket: to.socket}, (to.host === null) ? {} : {host: to.host});
    return (to.host === null) ? {to: end} : {to: end, tls: forward.tls, allow: forward.allow};
}

export default databases_pane;
