import items_view from '../../items_view.js';
import machine_icons from '../../machine_icons.js';
import page_under from '../../page_under.js';
import under_page from '../../under_page.js';
import volume_form from './volume_form.js';

// The encrypted volumes of several remotes in one list: each one's file, the folder it opens
// at, open or closed, and how full. Close and Grow from its row or its own page, Open with a
// passphrase, Delete on a closed one with Undo for a few seconds before the remote is asked;
// New volume, a page of its own (volume_form), makes one with a passphrase a person types, kept
// nowhere. Visual Agents makes and opens its own with keys it holds. A change shows at once,
// marked while the remote makes it. The host page gives the API of each remote, the colours
// and its usual classes: card, icon-button, dt-head-act, dot, muted, bad, primary, link; its
// list is the page's items-view, drawn as the manifest's columns say, imported from the page
// beside it.
const UNDO_SECONDS = 10;
// The remote each volume is on, beside the manifest's columns: the list is of several remotes
const MACHINE_COLUMN = [{at: 1, key: 'machine_title', label: 'Remote', room: 14, fold: 2}];
// A lock, the empty card's picture: the inside of a 24x24 svg
const LOCK_ICON = '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>';
const STATES = {
    open: {text: 'Open', note: ''},
    closed: {text: 'Closed', note: 'key required'},
    making: {text: 'Creating', note: 'formatting'},
    missing: {text: 'Missing', note: 'file not found'},
};

// How a process holds a volume, where the remote says it in more than a word or two
const HOW_WORDS = {'a container holds it': 'container'};

const volumes = {
    template: `
<section class="vol">
    <under-page :at="['volumes', 'new']" name="New volume">
        <volume-form :machines="machines_new" :key_safe="key_safe_here" :from="((refused === null) ? null : refused.model)" :said="((refused === null) ? '' : refused.said)" @make="new_make" @cancel="new_cancel"/>
    </under-page>
    <div v-for="entry of deleting" :key="entry.item.key" class="card vol-undo">
        <span v-if="(entry.phase === 'note')" class="vol-undo-text">{{ entry.text }}</span>
        <span v-else class="vol-undo-text">
            <span v-if="(entry.phase !== 'waiting')" class="spin"/>Deleting <code :title="entry.item.name">{{ entry.item.name }}</code> on {{ entry.item.machine_title }}{{ ((entry.phase === 'waiting') ? ' in ' + entry.left + ' s' : '…') }}
        </span>
        <button v-if="(entry.phase === 'waiting')" type="button" @click="delete_undo(entry)">Undo</button>
        <button v-if="(entry.phase === 'note')" type="button" class="link" aria-label="Close" @click="delete_forget(entry)">×</button>
    </div>
    <!-- The kit's table card: its title and count, Refresh and New volume at its right end; with
         none yet, what one is and how to make the first -->
    <items-view class="vol-table" title="Encrypted volumes" :items="items" module="volumes" item_key="key" :under="['volumes']" :name_of="(item => item.name)" :step="step_of" :opens="(item => (item.state !== 'making'))" state="state" :columns_added="MACHINE_COLUMN" :empty_busy="reading" :empty_icon="LOCK_ICON" empty_title="No encrypted volumes" :empty="(reading ? 'Loading…' : '')" actions_label="Change">
        <template #head_acts>
            <span class="vol-acts">
                <button type="button" class="icon-button" title="Refresh" aria-label="Refresh" :disabled="reading" @click="read"><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3"/><path d="M19.5 2.5v4.2h-4.2"/></svg></button>
                <button type="button" class="link dt-head-act" @click="click_new_volume"><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>New volume</button>
            </span>
        </template>
        <template #empty_act><button type="button" class="primary" @click="click_new_volume"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>New volume</button></template>
        <template #cell-state="{item}">
            <span class="vol-state" :title="state_of(item).note">
                <span class="dot" :class="{running: (item.state === 'open'), failed: (item.state === 'missing')}"/>
                {{ state_of(item).text }}
            </span>
        </template>
        <template #cell-used="{item}">
            <span class="vol-numbers">
                {{ used_text(item) }}
                <small v-if="(item.on_disk !== null)" class="muted vol-line">{{ bytes_text(item.on_disk) }} on disk</small>
            </span>
        </template>
        <template #actions="{item: row}">
            <span v-if="(pending[row.key] !== undefined)" class="muted"><span class="spin"/>{{ pending[row.key] }}</span>
            <!-- The same ones whatever state it is in, Open and Close in one place: what cannot be
                 pressed now is disabled -->
            <template v-else>
                <button v-if="(row.state === 'open')" type="button" :disabled="row.offline" data-words="Open… Close" @click="close(row)">Close</button>
                <button v-else type="button" :disabled="(row.offline || (row.state !== 'closed') || (row.passphrase !== true))" :title="((row.state !== 'closed') ? state_of(row).text : ((row.passphrase === true) ? null : 'Key required'))" data-words="Open… Close" @click="open_show(row)">Open…</button>
                <button type="button" :disabled="(row.offline || (row.state !== 'open'))" :title="((row.state === 'open') ? null : 'Not open')" @click="grow_show(row)">Grow…</button>
                <button type="button" class="danger" :disabled="(row.offline || (['closed', 'missing'].includes(row.state) === false))" :title="((row.state === 'open') ? 'Open' : null)" @click="delete_start(row)">Delete</button>
            </template>
        </template>
        <!-- Under a volume: the form that grows or opens it, and what the remote said -->
        <template #below="{item: row}">
            <form v-if="(grow_key === row.key)" class="vol-ask" @submit.prevent="grow(row)" @keydown.esc="grow_hide">
                <label for="vol-size">New size, now {{ bytes_text(row.size) }}</label>
                <input id="vol-size" ref="size" v-model.trim="grow_size" class="vol-size" placeholder="40G" autocomplete="off" spellcheck="false" required>
                <button type="submit" class="primary" :disabled="(grow_size === '')">Grow</button>
                <button type="button" @click="grow_hide">Cancel</button>
            </form>
            <form v-if="(open_key === row.key)" class="vol-ask" @submit.prevent="open_volume(row)" @keydown.esc="open_hide">
                <label for="vol-pass">Passphrase</label>
                <span class="vol-pass">
                    <input id="vol-pass" ref="passphrase" v-model="open_passphrase" :type="(open_shown ? 'text' : 'password')" autocomplete="current-password" autocapitalize="none" spellcheck="false" required>
                    <button type="button" class="link" :aria-pressed="open_shown" aria-label="Show the passphrase" data-words="Show Hide" @click="open_shown = (open_shown === false)">{{ open_shown ? 'Hide' : 'Show' }}</button>
                </span>
                <button type="submit" class="primary" :disabled="((open_passphrase === '') || (key_safe_here === false))">Open</button>
                <button type="button" @click="open_hide">Cancel</button>
                <span v-if="(key_safe_here === false)" class="bad">HTTPS or localhost required</span>
            </form>
            <template v-if="(said[row.key] !== undefined)">
                <div class="vol-said">
                    <span v-if="(said[row.key].note !== undefined)" class="muted">{{ said[row.key].note }}</span>
                    <span v-else class="bad">{{ said[row.key].error }}</span>
                    <button type="button" class="link" aria-label="Close" @click="said_clear(row)">×</button>
                </div>
                <div v-if="(said[row.key].users !== undefined)" class="vol-users">
                    <table>
                        <thead><tr><th>Process</th><th>PID</th><th>User</th><th>Terminal</th><th>Uses</th></tr></thead>
                        <tbody>
                            <tr v-for="user of said[row.key].users" :key="user.pid">
                                <td><code>{{ user.command }}</code></td>
                                <td>{{ user.pid }}</td>
                                <td>{{ user.user }}</td>
                                <td>{{ user.terminal || '—' }}</td>
                                <td>{{ HOW_WORDS[user.how] || user.how }}</td>
                            </tr>
                        </tbody>
                    </table>
                </div>
            </template>
        </template>
        <!-- How many there are, and each remote whose volumes are not among them -->
        <template #foot="{items: volumes}">
            <span v-if="(volumes.length > 0)">{{ volumes_text(volumes) }}</span>
            <span v-for="note of notes" :key="note.machine" class="vol-note" :class="{bad: note.bad}"><b>{{ note.title }}</b> {{ note.text }}</span>
        </template>
    </items-view>
</section>
`,
    components: {'items-view': items_view, 'under-page': under_page, 'volume-form': volume_form},
    props: {
        // [{name, title, base, offline, user, tile}]: each remote, the base of its volumes API,
        // the user its agent runs as, who owns a volume made here, and how a form's tile draws
        // it (machine_tile), where the page has more to say of it than its name
        machines: {type: Array, required: true},
    },
    data: function () {
        return {
            MACHINE_COLUMN,
            HOW_WORDS,
            LOCK_ICON,
            items: [],
            notes: [],
            reading: false,
            // A row while the remote works on it: key → what is being done
            pending: {},
            // A row's refusal: key → {error, users}
            said: {},
            // Rows deleted, their row gone, and what is said over the list of one that was, or
            // could not be made: {item, above, left, phase: waiting|sending|note, text}
            deleting: [],
            grow_key: null,
            grow_size: '',
            open_key: null,
            open_passphrase: '',
            open_shown: false,
            // What New volume asked for and the remote refused, for its form to come back as it
            // was: {model, said}
            refused: null,
        };
    },
    computed: {
        // Every remote as New volume asks about it: one offline, with no root agent or without
        // cryptsetup says so, as its line under the list does
        machines_new: function () {
            return this.machines.map(function (machine) {
                const note = this.notes.find(v => v.machine === machine.name);
                const why = (note !== undefined) ? note.text : (machine.offline ? 'offline' : '');
                const tile = {value: machine.name, title: machine.name, icon: machine_icons.server, dot: '', lines: [], meter: null, away: false};
                return Object.assign({}, machine, {why, tile: (machine.tile === undefined) ? tile : machine.tile});
            }, this);
        },
        // Why the volume the address names cannot be shown: its remote did not answer
        trouble: function () {
            const step = (page_under.at[0] === 'volumes') ? page_under.at[1] : undefined;
            const note = (step === undefined) ? undefined : this.notes.find(v => step.endsWith(`@${v.machine}`));
            return (note === undefined) ? '' : `${note.title}: ${note.text}`;
        },
        // A key leaves this page only over https or to this host's loopback, as the server
        // takes it
        key_safe_here: function () {
            const host = location.hostname;
            return (location.protocol === 'https:') || (host === 'localhost') || host.endsWith('.localhost') || (host === '127.0.0.1') || (host === '[::1]');
        },
    },
    watch: {
        trouble: function (text) {
            page_under.trouble_say(this, text);
        },
        machines: function (now, before) {
            function names(list) {
                return list.map(v => `${v.name}:${v.offline}`).join(' ');
            }
            if (names(now) !== names(before)) {
                this.read();
            }
        },
    },
    methods: {
        read: async function () {
            this.reading = true;
            const answers = await Promise.all(this.machines.map(v => this.machine_read(v)));
            this.items = answers.flatMap(v => v.items);
            this.notes = answers.filter(v => v.note !== null).map(v => v.note);
            this.reading = false;
        },
        machine_read: async function (machine) {
            const title = machine.title || machine.name;
            if (machine.offline) {
                // Its volumes stand as it said them last, with nothing to press, until it is back
                const items = this.items.filter(v => v.machine === machine.name).map(v => Object.assign({}, v, {offline: true}));
                return {items, note: {machine: machine.name, title, text: 'offline', bad: false}};
            }
            try {
                const answer = await fetch(machine.base, {cache: 'no-store'});
                const body = await answer.json();
                if (answer.ok === false) {
                    return {items: [], note: {machine: machine.name, title, text: body.error, bad: (answer.status !== 501)}};
                }
                return {items: body.items.map(v => this.item_of(machine, v)), note: null};
            }
            catch (error) {
                return {items: [], note: {machine: machine.name, title, text: error.message, bad: true}};
            }
        },
        item_of: function (machine, volume) {
            return Object.assign({}, volume, {key: `${machine.name}/${volume.name}`, machine: machine.name, machine_title: machine.title || machine.name, base: machine.base, offline: machine.offline});
        },
        close: async function (item) {
            await this.ask(item, 'close', {}, 'closing…');
        },
        grow_show: async function (item) {
            this.grow_key = item.key;
            this.grow_size = '';
            await this.$nextTick();
            this.$refs.size.focus();
        },
        grow_hide: function () {
            this.grow_key = null;
        },
        // A size the remote refused comes back in its box, to be typed right, unless another
        // volume is asked about by then; so does a passphrase below
        grow: async function (item) {
            const size = this.grow_size;
            this.grow_key = null;
            const taken = await this.ask(item, 'grow', {size}, `growing to ${size}…`);
            if ((taken === false) && (this.grow_key === null)) {
                this.grow_key = item.key;
                this.grow_size = size;
            }
        },
        open_show: async function (item) {
            this.open_key = item.key;
            this.open_passphrase = '';
            this.open_shown = false;
            await this.$nextTick();
            this.$refs.passphrase.focus();
        },
        open_hide: function () {
            this.open_key = null;
            this.open_passphrase = '';
        },
        open_volume: async function (item) {
            const key = this.open_passphrase;
            this.open_hide();
            const taken = await this.ask(item, 'open', {key}, 'opening…');
            if ((taken === false) && (this.open_key === null)) {
                this.open_key = item.key;
                this.open_passphrase = key;
            }
        },
        // notes@vps1: two remotes may each have one called notes
        step_of: function (item) {
            return `${item.name}@${item.machine}`;
        },
        click_new_volume: function () {
            this.refused = null;
            page_under.open(['volumes', 'new'], 'New volume');
        },
        new_cancel: function () {
            this.refused = null;
            page_under.leave();
        },
        // The row shows at once, marked while the remote makes it; a refusal brings the form
        // back as it was, with what the remote said, unless another page was opened since: then
        // it is said over the list
        new_make: async function (model) {
            const machine = this.machines.find(v => v.name === model.machine);
            // A key of its own: a name taken already must not clash with the row it would replace
            const item = Object.assign(this.item_of(machine, {name: model.name, owner: machine.user, target: model.target, state: 'making', size: null, on_disk: null, used: null, free: null}), {key: `${machine.name}/${model.name} new`});
            this.refused = null;
            page_under.leave();
            this.items.unshift(item);
            this.pending[item.key] = 'creating…';
            try {
                const answer = await fetch(machine.base, {method: 'POST', cache: 'no-store', body: JSON.stringify({name: model.name, owner: machine.user, target: model.target, size: model.size, key: model.passphrase, passphrase: true})});
                const reply = await answer.json();
                if (answer.ok === false) {
                    throw new Error(reply.error);
                }
                const made = this.item_of(machine, reply);
                this.items.splice(this.items.findIndex(v => v.key === item.key), 1, made);
                if ((reply.plain_left !== null) && (reply.plain_left !== undefined)) {
                    this.said[made.key] = {note: `Unencrypted copy kept: ${reply.plain_left}`};
                }
            }
            catch (error) {
                this.items = this.items.filter(v => v.key !== item.key);
                if (this.$el.isConnected === false) {
                    return;
                }
                if (page_under.at.length > 0) {
                    this.deleting.push({item, above: [], left: 0, phase: 'note', text: `Failed to create ${model.name} on ${item.machine_title}: ${error.message}`});
                    return;
                }
                this.refused = {model, said: error.message};
                page_under.open(['volumes', 'new'], 'New volume');
            }
            finally {
                delete this.pending[item.key];
            }
        },
        // The row goes at once, and its page back to the list; the remote is asked once the Undo
        // has had its seconds
        delete_start: function (item) {
            if (page_under.holds(['volumes', this.step_of(item)])) {
                page_under.leave();
            }
            const at = this.items.findIndex(v => v.key === item.key);
            // The rows above it, nearest last: it comes back under the nearest one still there
            const above = this.items.slice(0, at).map(v => v.key);
            this.items.splice(at, 1);
            delete this.said[item.key];
            this.deleting.push({item, above, left: UNDO_SECONDS, phase: 'waiting', text: ''});
            if (this.delete_timer === null) {
                this.delete_timer = setInterval(this.delete_tick, 1000);
            }
        },
        delete_tick: function () {
            for (const entry of this.deleting.filter(v => v.phase === 'waiting')) {
                entry.left -= 1;
                if (entry.left <= 0) {
                    this.delete_send(entry, false);
                }
            }
            if (this.deleting.some(v => v.phase === 'waiting') === false) {
                clearInterval(this.delete_timer);
                this.delete_timer = null;
            }
        },
        delete_undo: function (entry) {
            this.deleting = this.deleting.filter(v => v !== entry);
            const keys = this.items.map(v => v.key);
            const nearest = entry.above.findLast(v => keys.includes(v));
            this.items.splice((nearest === undefined) ? 0 : (keys.indexOf(nearest) + 1), 0, entry.item);
        },
        delete_forget: function (entry) {
            this.deleting = this.deleting.filter(v => v !== entry);
        },
        // A refusal brings the row back where it was, with what the remote said
        delete_send: async function (entry, keepalive) {
            const item = entry.item;
            entry.phase = 'sending';
            try {
                const answer = await fetch(`${item.base}/${encodeURIComponent(item.name)}/delete`, {method: 'POST', cache: 'no-store', keepalive, body: '{}'});
                const reply = await answer.json();
                if (answer.ok === false) {
                    throw Object.assign(new Error(reply.error), {reply});
                }
                if ((reply.target_left === null) || (reply.target_left === undefined)) {
                    this.delete_forget(entry);
                    return;
                }
                entry.text = `${item.name} deleted. Folder not empty, kept: ${reply.target_left}`;
                entry.phase = 'note';
            }
            catch (error) {
                this.delete_undo(entry);
                this.said[item.key] = (error.reply === undefined) ? {error: error.message} : error.reply;
            }
        },
        // Leaving the page is taken as no Undo: what waits is sent now
        delete_flush: function () {
            for (const entry of this.deleting.filter(v => v.phase === 'waiting')) {
                this.delete_send(entry, true);
            }
        },
        said_clear: function (item) {
            delete this.said[item.key];
        },
        // One call for one row: its answer is the volume as it is now, put in the row's place;
        // false when it was refused, and what was said stands under the row
        ask: async function (item, action, body, doing) {
            this.pending[item.key] = doing;
            delete this.said[item.key];
            try {
                const answer = await fetch(`${item.base}/${encodeURIComponent(item.name)}/${action}`, {method: 'POST', cache: 'no-store', body: JSON.stringify(body)});
                const reply = await answer.json();
                if (answer.ok === false) {
                    this.said[item.key] = reply;
                    return false;
                }
                const at = this.items.findIndex(v => v.key === item.key);
                if (at !== -1) {
                    this.items.splice(at, 1, Object.assign({}, item, reply));
                }
                return true;
            }
            catch (error) {
                this.said[item.key] = {error: error.message};
                return false;
            }
            finally {
                delete this.pending[item.key];
            }
        },
        state_of: function (item) {
            if ((item.state === 'closed') && (item.passphrase === true)) {
                return {text: 'Closed', note: 'passphrase required'};
            }
            return STATES[item.state] || {text: item.state, note: ''};
        },
        volumes_text: function (volumes) {
            return `${volumes.length} ${(volumes.length === 1) ? 'volume' : 'volumes'}, ${volumes.filter(v => (v.state === 'open')).length} open`;
        },
        used_text: function (item) {
            if (item.size === null) {
                return '';
            }
            if (item.used === null) {
                return this.bytes_text(item.size);
            }
            return `${this.bytes_text(item.used)} of ${this.bytes_text(item.size)}`;
        },
        bytes_text: function (bytes) {
            for (const [unit, size] of [['TB', 1024**4], ['GB', 1024**3], ['MB', 1024**2], ['KB', 1024]]) {
                if (bytes >= size) {
                    return `${Math.round(bytes/size*10)/10} ${unit}`;
                }
            }
            return `${bytes} B`;
        },
    },
    created: function () {
        this.delete_timer = null;
        window.addEventListener('pagehide', this.delete_flush);
        this.read();
    },
    unmounted: function () {
        window.removeEventListener('pagehide', this.delete_flush);
        clearInterval(this.delete_timer);
        this.delete_flush();
        page_under.trouble_say(this, '');
    },
};

export default volumes;
