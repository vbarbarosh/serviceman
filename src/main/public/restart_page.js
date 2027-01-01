import clock_of from './clock_of.js';
import format_ms from './format_ms.js';
import page_under from './page_under.js';
import under_page from './under_page.js';

// How many containers of a kind are named, the rest counted
const NAMES_SHOWN = 5;

// The page that asks before a machine is restarted, a step under the page it is asked from: why,
// what comes back by itself and what does not, what ends, whether serviceman itself goes with
// it, and what happens after. What it says is what serviceman reads of the machine as the page
// opens (GET /api/v1/remotes/<name>/restart); a part it could not read says so. Restart now asks
// for the restart and leads back, to where it is followed.
//
//     at        the steps to it: ['restart', '<name>']
//     remote    the machine's name
//     why       what wants it restarted, or null while nothing there does
//     now       ms, the page's clock
const restart_page = {
    template: `
<under-page :at="at" :name="title" :lost="(why === null)" :trouble="none_said" @open="load">
    <div class="item-card dt-page">
        <div class="item-top">
            <h1 class="item-what dt-page-name">Restart {{ remote }}</h1>
            <span class="item-acts">
                <button type="button" class="danger" :disabled="((facts === null) || (refused !== null) || asking)" @click="click_restart_now"><span data-words="Restart Restarting…">{{ (asking ? 'Restarting…' : 'Restart') }}</span></button>
                <button type="button" @click="click_cancel">Cancel</button>
            </span>
        </div>
        <p v-if="(refused !== null)" class="ask-note"><span class="bad value-line">{{ refused }}</span><button type="button" class="link" @click="click_look_again">Retry</button></p>
        <p v-else-if="(facts === null)" class="ask-note muted"><span class="spin"/>Loading…</p>
        <dl class="ask-rows">
            <dt>Reason</dt>
            <dd>{{ why }}</dd>
            <template v-if="(facts !== null)">
                <dt>Downtime</dt>
                <dd>{{ away_text }}</dd>
                <dt>Restarts</dt>
                <dd><div v-for="item of back" :key="item.text">{{ item.text }} <span v-if="(item.small !== '')" class="muted">{{ item.small }}</span></div></dd>
                <dt>Stops</dt>
                <dd><div v-for="item of ends" :key="item.text"><span :class="item.tone">{{ item.text }}</span> <span v-if="(item.small !== '')" class="muted">{{ item.small }}</span></div></dd>
                <template v-if="facts.serviceman_here">
                    <dt>serviceman</dt>
                    <dd class="warn">Down during the restart</dd>
                </template>
                <dt>Then</dt>
                <dd>Security check</dd>
            </template>
        </dl>
    </div>
</under-page>
`,
    components: {'under-page': under_page},
    props: {
        at: {type: Array, required: true},
        remote: {type: String, required: true},
        why: {type: String, default: null},
        now: {type: Number, required: true},
    },
    data: function () {
        // facts: what serviceman read of the machine, null until it answers; refused: why a
        // restart cannot be asked now, as the facts or the ask said, or null
        return {facts: null, refused: null, asking: false};
    },
    computed: {
        title: function () {
            return `Restart ${this.remote}`;
        },
        none_said: function () {
            return (this.why === null) ? 'No restart required' : '';
        },
        away_text: function () {
            const last = this.facts.last;
            if (last === null) {
                return '~1 min';
            }
            return `~${format_ms(last.down_ms)}, last ${clock_of(last.at)}`;
        },
        // What comes back by itself, a name a line: the agent, then the containers
        back: function () {
            const containers = this.facts.containers;
            const agent = [{text: 'agent', small: ''}];
            return (containers === null) ? agent : agent.concat(this.listed(containers.back, '', ''), this.listed(containers.serviceman, 'service', ''));
        },
        ends: function () {
            const out = [];
            const containers = this.facts.containers;
            if (containers === null) {
                out.push({text: `Failed to load containers: ${this.facts.errors.containers}`, small: '', tone: 'muted'});
            }
            else {
                out.push(...this.listed(containers.stay, 'no restart policy', 'bad'), ...this.listed(containers.maybe, 'on-failure', 'warn'));
            }
            if (this.facts.terminals === null) {
                out.push({text: `Failed to load terminals: ${this.facts.errors.terminals}`, small: '', tone: 'muted'});
            }
            else if (this.facts.terminals > 0) {
                out.push({text: `${this.facts.terminals} ${(this.facts.terminals === 1) ? 'terminal' : 'terminals'}`, small: '', tone: 'bad'});
            }
            out.push({text: 'processes without autostart', small: '', tone: ''});
            return out;
        },
    },
    methods: {
        load: async function () {
            this.facts = null;
            this.refused = null;
            try {
                const answer = await fetch(`/api/v1/remotes/${encodeURIComponent(this.remote)}/restart`, {cache: 'no-store'});
                const body = await answer.json();
                if (answer.ok === false) {
                    this.refused = body.error;
                    return;
                }
                this.facts = body;
                this.refused = body.refused;
            }
            catch (error) {
                this.refused = `serviceman: ${error.message}`;
            }
        },
        click_look_again: function () {
            this.load();
        },
        click_restart_now: async function () {
            this.asking = true;
            try {
                const answer = await fetch(`/api/v1/remotes/${encodeURIComponent(this.remote)}/restart`, {method: 'POST'});
                const body = await answer.json();
                if (answer.ok === false) {
                    this.refused = body.error;
                    return;
                }
                this.leave();
            }
            catch (error) {
                this.refused = `serviceman: ${error.message}`;
            }
            finally {
                this.asking = false;
            }
        },
        click_cancel: function () {
            this.leave();
        },
        // Out of this page, not of one gone to while the machine was being asked
        leave: function () {
            if (page_under.is_open(this.at)) {
                page_under.leave();
            }
        },
        // A line a name, the first ones, then how many more: what each is, or why it stops, small after it
        listed: function (names, small, tone) {
            const said = names.slice(0, NAMES_SHOWN).map(v => ({text: v, small, tone}));
            const rest = names.length - said.length;
            return (rest > 0) ? said.concat([{text: `+${rest}`, small, tone}]) : said;
        },
    },
};

export default restart_page;
