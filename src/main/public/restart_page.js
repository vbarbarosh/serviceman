import clock_of from './clock_of.js';
import format_ms from './format_ms.js';
import page_under from './page_under.js';
import under_page from './under_page.js';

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
            <h1 class="item-what dt-page-name">{{ title }}?</h1>
            <span class="item-acts">
                <button type="button" class="danger" :disabled="((facts === null) || (refused !== null) || asking)" @click="click_restart_now"><span v-if="asking" class="spin"/>{{ (asking ? 'Asking…' : 'Restart now') }}</button>
                <button type="button" @click="click_cancel">Cancel</button>
            </span>
        </div>
        <p v-if="(refused !== null)" class="ask-note"><span class="bad">{{ refused }}</span> <button type="button" class="link" @click="click_look_again">Look again</button></p>
        <p v-else-if="(facts === null)" class="ask-note muted"><span class="spin"/>looking at what runs there…</p>
        <dl class="ask-rows">
            <dt>Why</dt>
            <dd>{{ why }}</dd>
            <template v-if="(facts !== null)">
                <dt>Away for</dt>
                <dd>{{ away_text }}</dd>
                <dt>Comes back</dt>
                <dd>{{ back_text }}</dd>
                <dt>Ends</dt>
                <dd><span v-for="(item, index) of ends" :key="item.text"><span v-if="(index > 0)"> · </span><span :class="item.tone">{{ item.text }}</span></span></dd>
                <template v-if="facts.serviceman_here">
                    <dt>serviceman</dt>
                    <dd class="warn">runs on this machine too: this page goes away until it is back, and the restart is not followed</dd>
                </template>
                <dt>After</dt>
                <dd>a Security look as soon as its agent dials in again: a problem the restart mends goes then</dd>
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
            return (this.why === null) ? `${this.remote} wants no restart now.` : '';
        },
        away_text: function () {
            const last = this.facts.last;
            if (last === null) {
                return 'about a minute, as a machine usually is; no restart of it was counted yet';
            }
            return `about ${format_ms(last.down_ms)}: its last restart, ${format_ms(Math.max(0, this.now - last.at))} ago, back at ${clock_of(last.at)}`;
        },
        back_text: function () {
            const parts = ['its agent, as systemd starts it'];
            const containers = this.facts.containers;
            if (containers !== null) {
                if (containers.back.length > 0) {
                    parts.push(`${this.listed(containers.back)}, by their restart policy`);
                }
                if (containers.serviceman.length > 0) {
                    parts.push(`${this.listed(containers.serviceman)}, as serviceman starts its services`);
                }
            }
            return parts.join(' · ');
        },
        ends: function () {
            const out = [];
            const containers = this.facts.containers;
            if (containers === null) {
                out.push({text: `its containers are not known: ${this.facts.errors.containers}`, tone: 'muted'});
            }
            else {
                if (containers.stay.length > 0) {
                    out.push({text: `${this.listed(containers.stay)}, with no restart policy`, tone: 'bad'});
                }
                if (containers.maybe.length > 0) {
                    out.push({text: `${this.listed(containers.maybe)}, on-failure: back only if it ended with an error`, tone: 'warn'});
                }
            }
            if (this.facts.terminals === null) {
                out.push({text: `its kept terminals are not known: ${this.facts.errors.terminals}`, tone: 'muted'});
            }
            else if (this.facts.terminals > 0) {
                out.push({text: `${this.facts.terminals} kept ${(this.facts.terminals === 1) ? 'terminal' : 'terminals'}`, tone: 'bad'});
            }
            out.push({text: 'whatever else runs there that nothing starts at boot', tone: ''});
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
                this.refused = `serviceman did not answer: ${error.message}`;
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
                this.refused = `serviceman did not answer: ${error.message}`;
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
        // Three by name, the rest counted: web, db and 4 more
        listed: function (names) {
            const said = names.slice(0, 3);
            const rest = names.length - said.length;
            const head = (rest > 0) ? `${said.join(', ')} and ${rest} more` : ((said.length === 1) ? said[0] : `${said.slice(0, -1).join(', ')} and ${said[said.length - 1]}`);
            return `${head} (${names.length} ${(names.length === 1) ? 'container' : 'containers'})`;
        },
    },
};

export default restart_page;
