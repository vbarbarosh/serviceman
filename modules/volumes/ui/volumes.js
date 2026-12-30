import items_view from '../../items_view.js';
import machine_icons from '../../machine_icons.js';
import page_under from '../../page_under.js';
import under_page from '../../under_page.js';
import volume_form from './volume_form.js';

// The encrypted volumes of several machines in one list: each one's file, the folder it opens
// at, open or closed, and how full. Close and Grow from its row or its own page, Open with a
// passphrase, Delete on a closed one with Undo for a few seconds before the machine is asked;
// New volume, a page of its own (volume_form), makes one with a passphrase a person types, kept
// nowhere. Visual Agents makes and opens its own with keys it holds. A change shows at once,
// marked while the machine makes it. The host page gives the API of each machine, the colours
// and its usual classes: card, icon-button, dt-head-act, dot, muted, bad, primary, link; its
// list is the page's items-view, drawn as the manifest's columns say, imported from the page
// beside it.
const UNDO_SECONDS = 10;
// The machine each volume is on, beside the manifest's columns: the list is of several machines
const MACHINE_COLUMN = [{at: 1, key: 'machine_title', label: 'On', fold: 2}];
// A lock, the empty card's picture: the inside of a 24x24 svg
const LOCK_ICON = '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>';
const STATES = {
    open: {text: 'Open', note: ''},
    closed: {text: 'Closed', note: 'waits for its key'},
    making: {text: 'Making', note: 'formatting it, then opening'},
    missing: {text: 'Missing', note: 'its file is gone'},
};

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
    <!-- The kit's table card: its title and count, Refresh and New volume after them; with none
         yet, what one is and how to make the first -->
    <items-view class="vol-table" title="Encrypted volumes" :items="items" module="volumes" item_key="key" :under="['volumes']" :name_of="(item => item.name)" :says_of="says_of" :step="step_of" :opens="(item => (item.state !== 'making'))" state="state" :columns_added="MACHINE_COLUMN" :empty_busy="reading" :empty_icon="LOCK_ICON" empty_title="No encrypted volumes yet" :empty="(reading ? 'Asking the machines…' : 'LUKS in a file on one machine\\'s disk, opened at a folder of that machine: a stolen disk shows one file of random bytes. Visual Agents makes one on a machine the first time it needs it there; one made here opens with the passphrase you give it.')" actions_label="Change">
        <template #head_acts>
            <span class="vol-acts">
                <button type="button" class="icon-button" title="Refresh" aria-label="Refresh" :disabled="reading" @click="read"><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3"/><path d="M19.5 2.5v4.2h-4.2"/></svg></button>
                <button type="button" class="link dt-head-act" @click="click_new_volume"><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>New volume</button>
            </span>
        </template>
        <template #empty_act><button type="button" class="primary" @click="click_new_volume"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>New volume</button></template>
        <template #cell-state="{item}">
            <span class="vol-state">
                <span class="dot" :class="{running: (item.state === 'open'), failed: (item.state === 'missing')}"/>
                {{ state_of(item).text }}
            </span>
            <small v-if="(state_of(item).note !== '')" class="muted vol-line">{{ state_of(item).note }}</small>
        </template>
        <template #cell-used="{item}">
            <span class="vol-numbers">
                {{ used_text(item) }}
                <small v-if="(item.on_disk !== null)" class="muted vol-line">{{ bytes_text(item.on_disk) }} on disk</small>
            </span>
        </template>
        <template #actions="{item: row}">
            <span v-if="(pending[row.key] !== undefined)" class="muted"><span class="spin"/>{{ pending[row.key] }}</span>
            <template v-else-if="(row.state === 'open')">
                <button type="button" :disabled="row.offline" @click="grow_show(row)">Grow…</button>
                <button type="button" :disabled="row.offline" @click="close(row)">Close</button>
            </template>
            <template v-else-if="((row.state === 'closed') || (row.state === 'missing'))">
                <button v-if="((row.state === 'closed') && (row.passphrase === true))" type="button" :disabled="row.offline" @click="open_show(row)">Open…</button>
                <button type="button" class="danger" :disabled="row.offline" @click="delete_start(row)">Delete</button>
            </template>
        </template>
        <!-- Under a volume: the form that grows or opens it, and what the machine said -->
        <template #below="{item: row}">
            <form v-if="(grow_key === row.key)" class="vol-ask" @submit.prevent="grow(row)" @keydown.esc="grow_hide">
                <label for="vol-size">Now {{ bytes_text(row.size) }}. New size</label>
                <input id="vol-size" ref="size" v-model.trim="grow_size" class="vol-size" placeholder="40G" autocomplete="off" spellcheck="false" required>
                <button type="submit" class="primary" :disabled="(grow_size === '')">Grow</button>
                <button type="button" @click="grow_hide">Cancel</button>
            </form>
            <form v-if="(open_key === row.key)" class="vol-ask" @submit.prevent="open_volume(row)" @keydown.esc="open_hide">
                <label for="vol-pass">Passphrase of {{ row.name }}</label>
                <span class="vol-pass">
                    <input id="vol-pass" ref="passphrase" v-model="open_passphrase" :type="(open_shown ? 'text' : 'password')" autocomplete="current-password" autocapitalize="none" spellcheck="false" required>
                    <button type="button" class="link" :aria-pressed="open_shown" aria-label="Show the passphrase" @click="open_shown = (open_shown === false)">{{ open_shown ? 'Hide' : 'Show' }}</button>
                </span>
                <button type="submit" class="primary" :disabled="((open_passphrase === '') || (key_safe_here === false))">Open</button>
                <button type="button" @click="open_hide">Cancel</button>
                <span v-if="(key_safe_here === false)" class="bad">Only over https or from a page on this machine.</span>
            </form>
            <template v-if="(said[row.key] !== undefined)">
                <div class="vol-said">
                    <span v-if="(said[row.key].note !== undefined)" class="muted">{{ said[row.key].note }}</span>
                    <span v-else class="bad">{{ said[row.key].error }}</span>
                    <button type="button" class="link" aria-label="Close" @click="said_clear(row)">×</button>
                </div>
                <ul v-if="(said[row.key].users !== undefined)" class="vol-users">
                    <li v-for="user of said[row.key].users" :key="user.pid">
                        <code>{{ user.command }}</code>
                        <span class="muted">{{ ((user.terminal === null) || (user.terminal === undefined)) ? '' : 'terminal ' + user.terminal + ' · ' }}pid {{ user.pid }} · {{ user.user }} · {{ user.how }}</span>
                    </li>
                </ul>
            </template>
        </template>
        <!-- How many there are, and each machine whose volumes are not among them -->
        <template #foot="{items: volumes}">
            <span v-if="(volumes.length > 0)">{{ volumes_text(volumes) }}</span>
            <span v-for="note of notes" :key="note.machine" class="vol-note" :class="{bad: note.bad}"><b>{{ note.title }}</b> {{ note.text }}</span>
        </template>
    </items-view>
</section>
`,
    components: {'items-view': items_view, 'under-page': under_page, 'volume-form': volume_form},
    props: {
        // [{name, title, base, offline, user, tile}]: each machine, the base of its volumes API,
        // the user its agent runs as, who owns a volume made here, and how a form's tile draws
        // it (machine_tile), where the page has more to say of it than its name
        machines: {type: Array, required: true},
    },
    data: function () {
        return {
            MACHINE_COLUMN,
            LOCK_ICON,
            items: [],
            notes: [],
            reading: false,
            // A row while the machine works on it: key → what is being done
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
            // What New volume asked for and the machine refused, for its form to come back as it
            // was: {model, said}
            refused: null,
        };
    },
    computed: {
        // Every machine as New volume asks about it: one offline, with no root agent or without
        // cryptsetup says so, as its line under the list does
        machines_new: function () {
            return this.machines.map(function (machine) {
                const note = this.notes.find(v => v.machine === machine.name);
                const why = (note !== undefined) ? note.text : (machine.offline ? 'not connected' : '');
                const tile = {value: machine.name, title: machine.name, icon: machine_icons.server, dot: '', lines: [], meter: null, away: false};
                return Object.assign({}, machine, {why, tile: (machine.tile === undefined) ? tile : machine.tile});
            }, this);
        },
        // Why the volume the address names cannot be shown: its machine did not answer
        trouble: function () {
            const step = (page_under.at[0] === 'volumes') ? page_under.at[1] : undefined;
            const note = (step === undefined) ? undefined : this.notes.find(v => step.endsWith(`@${v.machine}`));
            return (note === undefined) ? '' : `${note.title}: ${note.text}`;
        },
        // A key leaves this page only over https or to this machine's loopback, as the server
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
                return {items: [], note: {machine: machine.name, title, text: 'not connected; its volumes show once it is', bad: false}};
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
        // A size the machine refused comes back in its box, to be typed right, unless another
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
        // The line under its name on its page: where it opens, and what it waits for
        says_of: function (item) {
            const note = this.state_of(item).note;
            return {text: [`a folder of ${item.machine_title || item.machine}: ${item.target}`, note].filter(v => ((v !== '') && (v !== undefined))).join(' · '), tone: (item.state === 'missing') ? 'bad' : ''};
        },
        // notes@vps1: two machines may each have one called notes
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
        // The row shows at once, marked while the machine makes it; a refusal brings the form
        // back as it was, with what the machine said, unless another page was opened since: then
        // it is said over the list
        new_make: async function (model) {
            const machine = this.machines.find(v => v.name === model.machine);
            // A key of its own: a name taken already must not clash with the row it would replace
            const item = Object.assign(this.item_of(machine, {name: model.name, owner: machine.user, target: model.target, state: 'making', size: null, on_disk: null, used: null, free: null}), {key: `${machine.name}/${model.name} new`});
            this.refused = null;
            page_under.leave();
            this.items.unshift(item);
            this.pending[item.key] = 'making…';
            try {
                const answer = await fetch(machine.base, {method: 'POST', cache: 'no-store', body: JSON.stringify({name: model.name, owner: machine.user, target: model.target, size: model.size, key: model.passphrase, passphrase: true})});
                const reply = await answer.json();
                if (answer.ok === false) {
                    throw new Error(reply.error);
                }
                const made = this.item_of(machine, reply);
                this.items.splice(this.items.findIndex(v => v.key === item.key), 1, made);
                if ((reply.plain_left !== null) && (reply.plain_left !== undefined)) {
                    this.said[made.key] = {note: `The plain files are copied in; the plain folder is kept as ${reply.plain_left} for you to delete.`};
                }
            }
            catch (error) {
                this.items = this.items.filter(v => v.key !== item.key);
                if (this.$el.isConnected === false) {
                    return;
                }
                if (page_under.at.length > 0) {
                    this.deleting.push({item, above: [], left: 0, phase: 'note', text: `${model.name} was not made on ${item.machine_title}: ${error.message}`});
                    return;
                }
                this.refused = {model, said: error.message};
                page_under.open(['volumes', 'new'], 'New volume');
            }
            finally {
                delete this.pending[item.key];
            }
        },
        // The row goes at once, and its page back to the list; the machine is asked once the Undo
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
        // A refusal brings the row back where it was, with what the machine said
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
                entry.text = `Deleted ${item.name} on ${item.machine_title}. Its folder ${reply.target_left} stays: files were written into it while it was closed.`;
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
                return {text: 'Closed', note: 'waits for its passphrase'};
            }
            return STATES[item.state] || {text: item.state, note: ''};
        },
        volumes_text: function (volumes) {
            return `${volumes.length} ${(volumes.length === 1) ? 'volume' : 'volumes'} · ${volumes.filter(v => (v.state === 'open')).length} open`;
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
