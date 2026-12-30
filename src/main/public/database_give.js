import app_database_give from './app_database_give.js';
import service_kind from './service_kind.js';
import step_frame from './step_frame.js';

const DATABASE_ICON = '<ellipse cx="12" cy="6" rx="8" ry="3"/><path d="M4 6v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6"/><path d="M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"/>';
const VARIABLE_ICON = '<path d="M8 4c-3 0-1 8-5 8 4 0 2 8 5 8M16 4c3 0 1 8 5 8-4 0-2 8-5 8"/>';
const LOCK_ICON = '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>';
const STEPS = [{key: 'apps', name: 'Apps', question: 'Which apps get it?', says: '', answer: ''}];

// Give it to an app, a level under a database's page: every app, those that reach the database to
// tick (on its machine, or a program on a machine its port is brought to, as an app's page
// offers them), then those that have it already, ticked and fixed, then the others, each saying why not.
// One ticked is given it as its page gives one, and finds it from its next start.
//
// Props
//     server     the database's server, as GET /api/v1/databases has it
//     database   the database, which has a user of its own
//     engine     its engine and version in words: PostgreSQL 17
//     env        the variable an app finds it in
//     services   every service, as the status has them
//
// Emits: given(said), all of them given it, in words; changed, some of them, before one failed;
// cancel
const database_give = {
    template: `
<step-frame :says="('An app given ' + database.name + ' finds its URL in ' + env + ' at its next start.')" :steps="STEPS" :step="0" mode="page" :switchable="false" :can_create="can_give" :busy="busy" busy_label="Giving…" :create_label="give_label" summary_title="What it does" @cancel="$emit('cancel')" @create="click_give">
    <template #apps>
        <p v-if="(cards.length === 0)" class="sf-hint">No app yet. One made later picks this database on its page.</p>
        <div v-else class="db-give-list" role="group" aria-label="The apps">
            <label v-for="card of cards" :key="card.name" class="db-give" :class="{on: (card.ticked && (card.has === false)), off: card.disabled}" :title="card.why">
                <input type="checkbox" :checked="card.ticked" :disabled="(card.disabled || busy)" @change="change_app(card.name)">
                <b>{{ card.name }}</b>
                <span class="muted">{{ card.line }}</span>
                <span v-if="card.ticked" class="db-give-end"><code>{{ card.env }}</code></span>
                <span v-else-if="card.disabled" class="db-give-end"><span class="muted">{{ card.why }}</span></span>
            </label>
        </div>
    </template>
    <template #summary>
        <p v-for="line of lines" :key="line.icon" class="sum-line"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" v-html="line.icon"/><span>{{ line.text }}</span></p>
    </template>
    <template #note>
        <span v-if="(error !== '')" class="bad" role="alert">{{ error }}</span>
        <span v-else class="muted" role="status">{{ said }}</span>
    </template>
</step-frame>
`,
    components: {'step-frame': step_frame},
    props: {
        server: {type: Object, required: true},
        database: {type: Object, required: true},
        engine: {type: String, required: true},
        env: {type: String, required: true},
        services: {type: Array, required: true},
    },
    emits: ['cancel', 'changed', 'given'],
    data: function () {
        // ticked: the apps ticked here, by name
        return {STEPS, ticked: [], busy: false, error: ''};
    },
    computed: {
        cards: function () {
            return this.services.map(v => this.card_of(v)).sort((a, b) => (card_rank(a) - card_rank(b)));
        },
        // Ticked, and still to be given it: one that has it since, or that nothing reaches any
        // more, is given nothing
        picked: function () {
            return this.cards.filter(v => (v.ticked && (v.has === false))).map(v => v.name);
        },
        can_give: function () {
            return (this.picked.length > 0) && (this.away_said === '');
        },
        // Its server is not there to be given now, or ''
        away_said: function () {
            if (this.server.online === false) {
                return `${this.server.title} is offline: it can be given once it is back`;
            }
            return (this.server.phase === 'up') ? '' : `${this.server.name} is not up: it can be given once it is`;
        },
        give_label: function () {
            if (this.picked.length === 0) {
                return 'Give it';
            }
            return (this.picked.length === 1) ? `Give it to ${this.picked[0]}` : `Give it to ${this.picked.length} apps`;
        },
        said: function () {
            if (this.away_said !== '') {
                return this.away_said;
            }
            if (this.picked.length > 0) {
                return `${this.picked.join(', ')} ${(this.picked.length === 1) ? 'has it from its' : 'have it from their'} next start`;
            }
            if (this.cards.some(v => (v.disabled === false))) {
                return 'Tick the apps to give it to';
            }
            if (this.cards.length === 0) {
                return '';
            }
            return this.cards.some(v => v.has) ? 'Every app that reaches it has it already' : 'No app reaches it now: each one says why';
        },
        lines: function () {
            const couch = (this.server.engine === 'couchdb');
            return [
                {icon: DATABASE_ICON, text: `${this.engine} in ${this.server.name} on ${this.server.title}`},
                {icon: VARIABLE_ICON, text: `Each app finds it in its variable at every start, signed in as ${this.database.user}`},
                {icon: LOCK_ICON, text: couch ? 'The password and the secret stay with serviceman' : 'The password stays with serviceman'},
            ];
        },
    },
    methods: {
        card_of: function (service) {
            const kind = service_kind(service);
            const machine = machine_of(service);
            const env = this.database.envs[service.name];
            const has = (env !== undefined);
            const why = has ? 'has it already' : this.why_not(service, machine);
            return {
                name: service.name,
                line: `${kind.word} · ${machine || 'serviceman'}`,
                env: has ? env : this.env,
                has,
                ticked: has || ((why === '') && this.ticked.includes(service.name)),
                disabled: (why !== ''),
                why,
            };
        },
        // Why this app cannot be given it, or ''
        why_not: function (service, machine) {
            if (service.type === 'files') {
                return 'a page: nothing serviceman starts';
            }
            if (service.runs_in === null) {
                return 'already running elsewhere: nothing serviceman starts';
            }
            if (machine === this.server.remote) {
                return '';
            }
            const forward = this.server.forwards.find(v => ((v.to.host === null) && (v.to.remote === machine) && (v.to.port !== null)));
            if (forward === undefined) {
                return `on ${machine}: its port is not brought there; + a machine under Reached from brings it`;
            }
            if (service.runs_in === 'container') {
                return `on ${machine}, in a container: a forward there is out of its reach`;
            }
            return forward.off ? `on ${machine}: its forward there is set aside` : '';
        },
        change_app: function (name) {
            this.ticked = this.ticked.includes(name) ? this.ticked.filter(v => (v !== name)) : this.ticked.concat([name]);
            this.error = '';
        },
        // Each one ticked given it, one after the other, as its page gives one. One given it is
        // ticked no more, so a try again after a refusal gives it to nobody twice
        click_give: async function () {
            if (this.busy || (this.can_give === false)) {
                return;
            }
            this.busy = true;
            this.error = '';
            const done = [];
            try {
                for (const app of this.picked) {
                    const env = await app_database_give(app, this.server.name, this.database.name, this.env);
                    this.ticked = this.ticked.filter(v => (v !== app));
                    done.push(`${app} finds it in ${env}`);
                }
                this.$emit('given', `${done.join('; ')}, from ${(done.length === 1) ? 'its' : 'their'} next start.`);
            }
            catch (error) {
                this.error = (done.length === 0) ? error.message : `${done.join('; ')}; then: ${error.message}`;
                this.$emit('changed');
            }
            finally {
                this.busy = false;
            }
        },
    },
};

// The machine a service is on, '' for one serviceman itself serves
function machine_of(service)
{
    return ((service.remotes === undefined) || (service.remotes.length === 0)) ? '' : service.remotes[0];
}

// Where an app stands in the list: those to tick first, then those that have it already, then
// those that cannot be given it
function card_rank(card)
{
    if (card.has) {
        return 1;
    }
    return card.disabled ? 2 : 0;
}

export default database_give;
