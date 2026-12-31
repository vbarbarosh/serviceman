import command_copy from './command_copy.js';
import terminal from 'terminal/terminal.js';
import unread_note from './unread_note.js';

// How often the list of kept terminals is asked again while the tab is open
const TERMINALS_POLL_MS = 5000;

// How long a terminal whose link dropped waits for its machine to answer again
const RECONNECT_TRIES = 30;
const RECONNECT_MS = 1000;

const NO_ANSWER = 'the answer never came back';

const NAMES = new Intl.ListFormat('en-GB');

// The row of a machine's terminals, as a terminal app has it: a tab each, × on each, + after; and
// under it what × asks before it ends a program too
//
//     ending    the terminal whose × waits for the machine's word, '' for none
//     asking    {name, running}, the terminal asked about and what runs in it, each as it was
//               typed, none where the machine could not say; null while nothing is asked
const term_tabs = {
    template: `
<div class="term-tabs" role="tablist">
    <div v-for="item of items" :key="item.name" class="term-tab" :class="{on: (item.name === pick)}" role="tab" :aria-selected="(item.name === pick)">
        <button type="button" class="term-tab-name" :title="kept_said(item)" @click="$emit('pick', item.name)">{{ label(item.name) }} <span v-if="item.fence" class="tag">fenced</span></button>
        <button type="button" class="term-tab-end" :disabled="(ending === item.name)" :title="('End ' + label(item.name))" :aria-label="('End ' + label(item.name))" @click="$emit('end', item.name)">
            <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 6l12 12M18 6L6 18"/></svg>
        </button>
    </div>
    <button type="button" class="term-tab-add" title="A new terminal, kept running on the machine" aria-label="A new terminal" @click="$emit('create')">
        <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 5v14M5 12h14"/></svg>
    </button>
    <span v-if="(error !== null)" class="bad">{{ error }}</span>
    <span class="term-tabs-right">
        <command-copy :commands="commands"/>
    </span>
</div>
<div v-if="(asking !== null)" class="term-ask" role="alert">
    <div>
        <span><code v-if="(asking.running.length > 0)" :title="asking.running.join(', ')">{{ asking.running[0] }}</code> {{ asked_words }}</span>
        <button type="button" class="danger" @click="$emit('end_yes')">{{ asked_yes }}</button>
        <button type="button" @click="$emit('end_no')">Cancel</button>
    </div>
</div>
`,
    components: {'command-copy': command_copy},
    props: ['items', 'pick', 'machine', 'error', 'commands', 'asking', 'ending'],
    emits: ['pick', 'end', 'end_yes', 'end_no', 'create'],
    computed: {
        // What the question says after the program it names: the others are counted
        asked_words: function () {
            const count = this.asking.running.length;
            const where = this.label(this.asking.name);
            if (count === 0) {
                return `What runs in ${where}, if anything does, ends with it.`;
            }
            return (count === 1) ? `is running in ${where}, and ends with it.` : `and ${count - 1} more are running in ${where}, and end with it.`;
        },
        asked_yes: function () {
            return ['End it', 'End both'][this.asking.running.length] || 'End all';
        },
    },
    methods: {
        // The terminals + makes are numbered, and read as a terminal app's tabs do
        label: function (name) {
            return /^\d+$/.test(name) ? `${name} · Shell` : name;
        },
        // A fenced one says whose it is and what it sees (terminals_seen)
        kept_said: function (item) {
            const said = [`Kept running on ${this.machine}`];
            if (item.opened_with !== undefined) {
                said.push(`Opened with the token "${item.opened_with}"`);
            }
            if (item.fence) {
                said.push(`It sees ${NAMES.format(item.fence.folders.concat('the machine\'s programs', item.fence.internet ? 'the internet' : []))}, nothing else${item.fence.ai_box ? ', and opens ai-box\'s boxes on those folders' : ''}`);
            }
            return said.join('\n');
        },
    },
};

// The terminals of a machine. Each is kept running there by its agent, so leaving the page,
// or a restart of serviceman or of the agent, leaves it as it was; joining it again hands back
// what it printed, and the page's own terminal scrolls through it. × ends one, its tab gone with
// it, and asks first where a program runs in it.
const remote_shell = {
    template: `
<terminal v-if="(url !== null)" id="detail" :key="url" class="term-card" :url="url" :theme="theme" :restart="false" @ended="closed">
    <template #head>
        <div>
            <p class="muted term-lead">Terminals kept running on {{ view.name }}: + opens one, × ends one.</p>
            <term-tabs :items="shown" :pick="pick" :machine="view.name" :error="error" :commands="picked_commands" :asking="ask_shown" :ending="ending" @pick="pick = $event" @end="click_end" @end_yes="click_end_yes" @end_no="click_end_no" @create="create"/>
        </div>
    </template>
</terminal>
<article v-else id="detail" class="terminal term-card">
    <div>
        <p class="muted term-lead">Terminals kept running on {{ view.name }}: + opens one, × ends one.</p>
        <term-tabs :items="shown" :pick="pick" :machine="view.name" :error="(none ? error : null)" :commands="picked_commands" :asking="ask_shown" :ending="ending" @pick="pick = $event" @end="click_end" @end_yes="click_end_yes" @end_no="click_end_no" @create="create"/>
    </div>
    <p v-if="none" class="muted">No terminals on {{ view.name }}: + opens one, and it keeps running when the page closes.</p>
    <unread-note v-else reading="opening…" :trouble="trouble" @again="again"/>
</article>
`,
    components: {'term-tabs': term_tabs, terminal, 'unread-note': unread_note},
    // terminal  the terminal the address names, or the one last open on this machine
    // prefer    the terminal last open on any machine: opened here too when this one has it
    // base      the Terminal module's API, when it is not this host's for the machine (module-host)
    props: ['view', 'theme', 'terminal', 'prefer', 'base'],
    emits: ['terminal'],
    data: function () {
        // `pick` is the terminal shown; `made` are the ones this page opened that the list has
        // not heard of yet; `gone` the ones it ended that the list may still name; `url` the
        // stream the one shown is joined through, `joining` counts the joins asked for, so only
        // the last one's answer is taken, and `unjoined` is why it was refused, '' for none;
        // `ending` and `asking` are what a × waits for (term_tabs)
        return {pick: null, made: [], gone: [], items: [], url: null, joining: 0, loaded: false, error: null, unjoined: '', ending: '', asking: null};
    },
    computed: {
        terms_base: function () {
            return this.base ? this.base : `/api/v1/remotes/${encodeURIComponent(this.view.name)}/terminals`;
        },
        // Oldest first, so a new terminal takes the end of the row and nothing moves
        shown: function () {
            const terminals = this.items.filter(v => this.gone.includes(v.name) === false);
            for (const item of this.made) {
                if (terminals.some(v => v.name === item.name) === false) {
                    terminals.push(item);
                }
            }
            if ((this.pick !== null) && (terminals.some(v => v.name === this.pick) === false)) {
                terminals.push({name: this.pick, created_at: Date.now(), attached: 1});
            }
            return terminals.sort((a, b) => (a.created_at - b.created_at) || a.name.localeCompare(b.name));
        },
        // What × asks, while the terminal it is about is there
        ask_shown: function () {
            return ((this.asking !== null) && this.shown.some(v => v.name === this.asking.name)) ? this.asking : null;
        },
        // The machine said it keeps no terminal
        none: function () {
            return this.loaded && (this.pick === null);
        },
        // Why there is no terminal to show, '' while it is only on its way
        trouble: function () {
            if (this.pick !== null) {
                return (this.unjoined === '') ? '' : `The terminal could not be opened: ${this.unjoined}`;
            }
            return (this.error === null) ? '' : `The terminals could not be read: ${this.error}`;
        },
        // What joins the terminal shown by hand, once the list has heard of it
        picked_commands: function () {
            const found = this.items.find(v => v.name === this.pick);
            return ((found === undefined) || (found.command === undefined)) ? undefined : [found.command];
        },
    },
    watch: {
        // The address follows the terminal shown; one the page opened by itself, or none left,
        // replaces it
        pick: function (next, prev) {
            this.$emit('terminal', {name: next, replace: (prev === null) || (next === null)});
            this.join();
        },
    },
    methods: {
        again: function () {
            if (this.pick === null) {
                this.terminals_load();
                return;
            }
            this.join();
        },
        // Opening a name that is not running makes it, so a new terminal is only a new pick: the
        // lowest number no terminal has
        create: function () {
            let n = 1;
            while (this.shown.some(v => v.name === String(n))) {
                n++;
            }
            this.made.push({name: String(n), created_at: Date.now(), attached: 1});
            this.pick = String(n);
            setTimeout(() => this.terminals_load(), 1000);
        },
        // × ends a terminal while nothing runs in it beside its shell. What does would end with it:
        // the machine leaves both then and names it, and the page asks
        click_end: async function (name) {
            this.ending = name;
            this.asking = null;
            const left = await this.end_idle(name);
            this.ending = '';
            if (left.running === undefined) {
                this.ended(name);
                return;
            }
            this.asking = {name, running: left.running};
        },
        click_end_yes: function () {
            return this.end(this.asking.name);
        },
        click_end_no: function () {
            this.asking = null;
        },
        // What the machine answered. One that could not say what runs (an agent from before the
        // question, a link that dropped) names nothing, and is asked about all the same
        end_idle: async function (name) {
            try {
                const answer = await fetch(`${this.terms_base}/${encodeURIComponent(name)}/end`, {method: 'POST', body: JSON.stringify({idle: true})});
                return answer.ok ? await answer.json() : {running: []};
            }
            catch {
                return {running: []};
            }
        },
        // The tab goes at once, and the one beside it is shown; the machine is told after
        end: async function (name) {
            this.ended(name);
            try {
                const answer = await fetch(`${this.terms_base}/${encodeURIComponent(name)}/end`, {method: 'POST'});
                if (answer.ok === false) {
                    this.error = (await answer.json()).error;
                }
            }
            catch {
                this.error = NO_ANSWER;
            }
        },
        // The terminal shown closed: `exit` was typed in it, or the link to the machine dropped
        // (its agent restarting, say). The machine says which: one still running is joined again.
        closed: async function () {
            const name = this.pick;
            await this.terminals_load();
            // A machine that is only reconnecting is waited for, not taken as an answer
            for (let i = 0; (i < RECONNECT_TRIES) && (this.error !== null); i++) {
                await new Promise(v => setTimeout(v, RECONNECT_MS));
                await this.terminals_load();
            }
            if (this.items.some(v => v.name === name)) {
                this.join();
                return;
            }
            this.ended(name);
        },
        // The terminal shown, joined through the stream its join answers: one stream a join, so
        // it is asked for again each time the terminal is joined again. Joining a name that is
        // not running makes it.
        join: async function () {
            const name = this.pick;
            const asked = ++this.joining;
            this.unjoined = '';
            if (name === null) {
                this.url = null;
                return;
            }
            try {
                const answer = await fetch(`${this.terms_base}/${encodeURIComponent(name)}/join`, {method: 'POST'});
                const body = await answer.json();
                if (asked !== this.joining) {
                    return;
                }
                if (answer.ok === false) {
                    this.url = null;
                    this.unjoined = body.error;
                    return;
                }
                this.url = body.url;
            }
            catch {
                if (asked === this.joining) {
                    this.url = null;
                    this.unjoined = NO_ANSWER;
                }
            }
        },
        // A terminal gone, by its × or by `exit` typed in it: its tab goes with it
        ended: function (name) {
            const at = this.shown.findIndex(v => v.name === name);
            const rest = this.shown.filter(v => v.name !== name);
            this.gone.push(name);
            this.made = this.made.filter(v => v.name !== name);
            if ((this.asking !== null) && (this.asking.name === name)) {
                this.asking = null;
            }
            if (this.pick === name) {
                this.pick = (rest.length === 0) ? null : rest[Math.min(at, rest.length - 1)].name;
            }
        },
        terminals_load: async function () {
            try {
                const answer = await fetch(this.terms_base, {cache: 'no-store'});
                const body = await answer.json();
                if (answer.ok === false) {
                    this.error = body.error;
                    return;
                }
                this.error = null;
                this.items = body.items;
                this.made = this.made.filter(v => body.items.some(vv => vv.name === v.name) === false);
                // A name ended here leaves the list once the machine has caught up, and a new
                // terminal may take it again then
                this.gone = this.gone.filter(v => body.items.some(vv => vv.name === v));
                // The page opens on the terminal named for this machine, then on the one of the name
                // last open on another machine, then on the oldest. Nothing is made by opening the
                // page: with none running, + is the way to one, and a name the machine does not
                // list (ended since) is never made again.
                if ((this.loaded === false) && (this.pick === null) && (this.items.length > 0)) {
                    if (this.items.some(v => v.name === this.terminal)) {
                        this.pick = this.terminal;
                    }
                    else if (this.items.some(v => v.name === this.prefer)) {
                        this.pick = this.prefer;
                    }
                    else {
                        this.pick = this.shown[0].name;
                    }
                }
                this.loaded = true;
            }
            catch {
                this.error = NO_ANSWER;
            }
        },
    },
    mounted: function () {
        this.terminals_load();
        this.timer = setInterval(() => this.terminals_load(), TERMINALS_POLL_MS);
    },
    unmounted: function () {
        clearInterval(this.timer);
    },
};

export default remote_shell;
