import app_host_of from './app_host_of.js';
import app_name_field from './app_name_field.js';
import app_name_wrong from './app_name_wrong.js';
import control_call from './control_call.js';
import machine_tile from './machine_tile.js';
import step_frame from './step_frame.js';

// A new app on a socket, step by step: its name, then the socket file its program listens on, in
// serviceman's own folder or on a machine. serviceman answers the app's address by passing every
// request into that file; nothing is started, the app is its own to run.
//
//     tiles     the machines there are, as machine_tiles makes them
//     names     the names every service has
//     suffix    what an app's address has after its name: localhost
//     folder    the folder serviceman keeps its own things in: data
//
// Emits: made(said), what was answered, with the socket and the machine it was given; cancel
const app_socket_add = {
    template: `
<step-frame says="A program you run yourself, which listens on a file: serviceman gives it an address." :steps="steps" :step="step" :mode="mode" :can_next="step_ok.ok" :next_title="step_ok.why" :busy="busy" create_label="Add the app" busy_label="Adding…" @step="step_go" @mode="mode = $event" @typed="note = ''" @cancel="$emit('cancel')" @create="add">
    <template #name>
        <app-name-field ref="name" v-model="name" :wrong="name_wrong" :suffix="suffix" placeholder="agency" @enter="go_on"/>
    </template>
    <template #where>
        <div class="machine-cards" role="radiogroup" aria-label="Where its socket is">
            <button type="button" role="radio" class="machine-card" :class="{on: (remote === '')}" :aria-checked="(remote === '')" @click="remote = ''">
                <span class="kt-icon"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true" v-html="FOLDER_ICON"/></span>
                <b>serviceman</b>
                <span class="muted">its own <code>{{ folder }}/</code>, which <code>bin/run</code> gives its container</span>
            </button>
            <machine-tile v-for="item of tiles" :key="item.value" :item="item" :on="(item.value === remote)" @click="remote = item.value"/>
        </div>
        <div class="sf-field">
            <label for="app-new-socket">Its socket{{ (remote === '') ? '' : (' on ' + remote) }}</label>
            <input id="app-new-socket" v-model.trim="socket" class="sf-mono" :class="{wrong: (socket_wrong !== '')}" :placeholder="socket_default" spellcheck="false" autocomplete="off" autocapitalize="none" aria-describedby="app-new-socket-hint" :aria-invalid="(socket_wrong !== '')" @keydown.enter="go_on">
            <p id="app-new-socket-hint" class="sf-hint" :class="{bad: (socket_wrong !== '')}">
                <template v-if="(socket_wrong !== '')">{{ socket_wrong }}</template>
                <template v-else>Left empty, it is <code>{{ socket_default }}</code><template v-if="(remote !== '')">; <code>~</code> is the home of the user its agent runs as</template>.</template>
            </p>
        </div>
    </template>
    <template #check>
        <div class="check-rows">
            <div v-for="line of lines" :key="line.key" class="check-row">
                <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true" v-html="line.icon"/>
                <span class="cr-text"><span class="mono">{{ line.text }}</span><span class="muted">{{ line.note }}</span></span>
                <button type="button" class="link" @click="step = steps.findIndex(v => (v.key === line.key))">Change</button>
            </div>
        </div>
    </template>
    <template #summary>
        <p v-for="line of lines" :key="line.key" class="sum-line"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true" v-html="line.icon"/><span>{{ line.text }}<template v-if="(line.note !== '')">, {{ line.note }}</template></span></p>
    </template>
    <template #note>
        <span class="bad">{{ note }}</span>
    </template>
</step-frame>
`,
    components: {'app-name-field': app_name_field, 'machine-tile': machine_tile, 'step-frame': step_frame},
    props: {
        tiles: {type: Array, required: true},
        names: {type: Array, required: true},
        suffix: {type: String, required: true},
        folder: {type: String, required: true},
    },
    emits: ['cancel', 'made'],
    data: function () {
        // remote: '' for serviceman's own folder, where a new one starts, or a machine; socket:
        // the path typed, '' for the one its name gives
        return {FOLDER_ICON: ICONS.where, name: '', remote: '', socket: '', step: 0, mode: 'steps', busy: false, note: ''};
    },
    computed: {
        // Its name, where it listens, then Check, which on one page is the summary beside it
        steps: function () {
            const out = [
                {key: 'name', name: 'Name', question: 'What is it called?', says: 'Its address is named after it, and its socket until another is typed.', answer: this.name},
                {key: 'where', name: 'Socket', question: 'Which file does it listen on?', says: 'Your app makes it when it starts listening; serviceman passes every request into it.', answer: this.socket_path},
            ];
            if (this.mode === 'steps') {
                out.push({key: 'check', name: 'Check', question: 'Check, then add it', says: 'Nothing is started: the app is yours to run.', answer: ''});
            }
            return out;
        },
        // On its way its name is its own, though serviceman may list it before it answers
        name_wrong: function () {
            return this.busy ? '' : app_name_wrong(this.name, this.names);
        },
        // On serviceman's own side a path is in its folder unless it says another
        socket_wrong: function () {
            return ((this.remote === '') || (this.socket === '') || /^~?\//.test(this.socket)) ? '' : `Its path on ${this.remote} is from / or from ~/`;
        },
        // In serviceman's own folder on its side, in the agent's home on a machine
        socket_default: function () {
            const label = (this.name === '') ? '<name>' : this.name.replace(/_/g, '-');
            return (this.remote === '') ? `${this.folder}/sockets/${label}.sock` : `~/${label}.sock`;
        },
        socket_path: function () {
            return (this.socket === '') ? this.socket_default : this.socket;
        },
        // What is still missing or wrong, by its step, in their order
        waits: function () {
            return [{key: 'name', text: this.name_wrong}, {key: 'where', text: this.socket_wrong}].filter(v => (v.text !== ''));
        },
        // What the open step wants before Next; on one page and at Check, all of them
        step_ok: function () {
            const key = this.steps[Math.min(this.step, this.steps.length - 1)].key;
            const wait = this.waits.find(v => ((this.mode === 'page') || (key === 'check') || (v.key === key)));
            return (wait === undefined) ? {ok: true, why: ''} : {ok: false, why: wait.text};
        },
        // What it comes to, a line a step
        lines: function () {
            return [
                {key: 'name', icon: ICONS.name, text: this.name || 'No name yet', note: (this.name === '') ? '' : `opens at ${app_host_of(this.name, this.suffix)}`},
                {key: 'where', icon: ICONS.where, text: this.socket_path, note: (this.remote === '') ? 'on serviceman\'s own side' : `on ${this.remote}`},
            ];
        },
    },
    methods: {
        step_go: function (index) {
            if ((index > this.step) && (this.step_ok.ok === false)) {
                return;
            }
            this.step = index;
        },
        // Enter in a field: on to the next step, or Add where all of them are on one page
        go_on: function () {
            if (this.mode === 'steps') {
                this.step_go(this.step + 1);
                return;
            }
            this.add();
        },
        add: async function () {
            if (this.busy) {
                return;
            }
            if (this.waits.length > 0) {
                this.note = this.waits[0].text;
                return;
            }
            const given = {socket: this.socket_path, remote: this.remote};
            this.busy = true;
            this.note = '';
            try {
                const said = await control_call(`/api/v1/apps/${encodeURIComponent(this.name)}/socket`, 'PUT', given);
                this.$emit('made', Object.assign({}, said, given));
            }
            catch (error) {
                this.note = error.message;
                this.busy = false;
            }
        },
    },
    mounted: function () {
        this.$refs.name.focus();
    },
};

// The insides of 24x24 stroked svgs
const ICONS = {
    name: '<path d="M3 12V4h8l10 10-8 8z"/><circle cx="7.5" cy="8.5" r="1.5"/>',
    where: '<path d="M3 6.5A1.5 1.5 0 0 1 4.5 5H9l2 2h8.5A1.5 1.5 0 0 1 21 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5z"/>',
};

export default app_socket_add;
