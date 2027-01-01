import form_icons from './form_icons.js';
import forward_end_parse from './forward_end_parse.js';
import forward_end_text from './forward_end_text.js';
import forward_here_parse from './forward_here_parse.js';
import forwards_write from './forwards_write.js';
import remote_title_of from './remote_title_of.js';
import state_folder_of from './state_folder_of.js';
import step_frame from './step_frame.js';

// A forward's two ends and its label: a new one's, step by step, or one there is, changed on its
// own page.
//
//     forward    the forward changed, as the status has it; null for a new one
//
// Emits: saved(label), once it is written; cancel
const forward_form = {
    template: `
<step-frame :title="((forward === null) ? 'New forward' : '')" :steps="steps" :step="step" :mode="mode_now" :switchable="(forward === null)" :can_next="step_ok.ok" :next_title="step_ok.why" :busy="busy" :create_label="((forward === null) ? 'Add' : 'Save')" @step="step_go" @mode="mode = $event" @typed="report('', false)" @cancel="$emit('cancel')" @create="write">
    <template #from>
        <div class="sf-end" :class="{on: (mode_now === 'steps')}">
            <div class="sf-field">
                <label for="fwd-from-machine">Machine</label>
                <select id="fwd-from-machine" ref="first" v-model="fresh.from_remote">
                    <option value="">Select machine…</option>
                    <option v-for="item of machine_options" :key="item.value" :value="item.value">{{ item.label }}</option>
                </select>
                <p v-if="(machine_options.length === 0)" class="sf-hint warn">No machines</p>
            </div>
            <div class="sf-field">
                <label for="fwd-from">Port or socket</label>
                <input id="fwd-from" v-model.trim="fresh.from" class="sf-mono" placeholder="3100" spellcheck="false" @keyup.enter="write">
                <p v-if="(from_says.text !== '')" class="sf-hint" :class="{bad: from_says.bad}">{{ from_says.text }}</p>
            </div>
        </div>
    </template>
    <template #to>
        <div :class="{'sf-flow': (mode_now === 'steps')}">
            <template v-if="(mode_now === 'steps')">
            <div class="sf-end">
                <div class="sf-field"><span class="sf-label">Machine</span><span class="sf-end-value words">{{ from_title }}</span></div>
                <div class="sf-field"><span class="sf-label">Port or socket</span><span class="sf-end-value">{{ fresh.from || '—' }}</span></div>
            </div>
            <span class="sf-arrow" aria-hidden="true"><svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M9 6l6 6-6 6"/></svg></span>
            </template>
            <div class="sf-end" :class="{on: (mode_now === 'steps')}">
                <div class="sf-field">
                    <label for="fwd-to-machine">Machine</label>
                    <select id="fwd-to-machine" v-model="fresh.to_remote">
                        <option value="">Select machine…</option>
                        <option :value="here_value">serviceman host</option>
                        <option v-for="item of machine_options" :key="item.value" :value="item.value">{{ item.label }}</option>
                    </select>
                </div>
                <div class="sf-field">
                    <label for="fwd-to">Port or socket</label>
                    <input id="fwd-to" v-model.trim="fresh.to" class="sf-mono" :placeholder="to_hint" spellcheck="false" @keyup.enter="write">
                    <p v-if="(to_says.text !== '')" class="sf-hint" :class="{bad: to_says.bad}">{{ to_says.text }}</p>
                </div>
            </div>
        </div>
    </template>
    <template #check>
        <div v-if="(mode_now === 'steps')" class="check-rows">
            <div v-for="row of check_rows" :key="row.key" class="check-row">
                <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true" v-html="row.icon"/>
                <span class="cr-text"><span>{{ row.title }}</span><span class="muted">{{ row.text }}</span></span>
                <button type="button" class="link" @click="step = row.step">Change</button>
            </div>
        </div>
        <div class="sf-field">
            <label for="fwd-label">Label</label>
            <input id="fwd-label" v-model.trim="fresh.label" class="sf-mono" :placeholder="(label_auto || 'loki')" maxlength="100" spellcheck="false" @keyup.enter="write">
        </div>
    </template>
    <template #summary>
        <p v-for="row of sum_rows" :key="row.key" class="sum-line"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true" v-html="row.icon"/><span class="sum-name">{{ row.name }}</span><span :class="{mono: row.mono}">{{ row.value }}</span></p>
    </template>
    <template #note>
        <span :class="(bad ? 'bad' : 'muted')">{{ note }}</span>
    </template>
</step-frame>
`,
    components: {'step-frame': step_frame},
    props: {
        forward: {type: Object, default: null},
        state: {type: Object, required: true},
    },
    emits: ['cancel', 'saved'],
    data: function () {
        // `editing` is the label the forward changed has in the config, null for a new one;
        // `here_value` is serviceman itself in the picker
        return {fresh: fresh_from(this.forward), editing: (this.forward === null) ? null : this.forward.label, step: 0, mode: 'steps', note: '', bad: false, busy: false, here_value: HERE};
    },
    computed: {
        machines: function () {
            return this.state.remotes;
        },
        machine_options: function () {
            return this.machines.map(v => ({value: v.name, label: `${this.title_of(v.name)}${(v.phase === 'online') ? '' : ' · offline'}`}));
        },
        // The machine the service is on, as the next step says it back
        from_title: function () {
            return (this.fresh.from_remote === '') ? '—' : this.title_of(this.fresh.from_remote);
        },
        // Each end as typed, said back in words under its box
        from_says: function () {
            return end_says(this.fresh.from_remote, this.fresh.from, false);
        },
        // The folder a socket of serviceman's own lands in, as its owner sees it beside the
        // config: data/ under bin/run
        state_folder: function () {
            return state_folder_of(this.state);
        },
        // What the box under the picker asks for: on serviceman itself a path inside its state dir
        to_hint: function () {
            return (this.fresh.to_remote === HERE) ? 'sockets/loki.sock or 3100' : '~/loki.sock or 3100';
        },
        to_says: function () {
            if (this.fresh.to_remote === HERE) {
                return here_says(this.fresh.to, this.state_folder);
            }
            const says = end_says(this.fresh.to_remote, this.fresh.to, true);
            if ((says.bad === false) && this.one_machine && end_loops(forward_end_parse(this.fresh.from_remote, this.fresh.from), forward_end_parse(this.fresh.to_remote, this.fresh.to))) {
                return {text: 'Same as From', bad: true};
            }
            return says;
        },
        // A change is one page; a new one step by step, or one page
        mode_now: function () {
            return (this.forward === null) ? this.mode : 'page';
        },
        // From, To, then Review, which on one page is its label alone
        steps: function () {
            const check = (this.mode_now === 'steps') ? {name: 'Review', answer: ''} : {name: 'Label', answer: this.fresh.label || this.label_auto};
            return [
                {key: 'from', name: 'From', answer: (this.fresh.from === '') ? '' : `${this.from_title} ${this.fresh.from}`},
                {key: 'to', name: 'To', answer: (this.fresh.to === '') ? '' : this.fresh.to},
                Object.assign({key: 'check'}, check),
            ];
        },
        // What the open step wants before Next: both halves of its end, and nothing said wrong
        step_ok: function () {
            const key = this.steps[Math.min(this.step, this.steps.length - 1)].key;
            const is_page = (this.mode_now === 'page');
            if ((is_page || (key === 'from')) && ((this.fresh.from_remote === '') || (this.fresh.from === '') || this.from_says.bad)) {
                return {ok: false, why: this.from_says.bad ? this.from_says.text : ((this.fresh.from_remote === '') ? 'Machine required' : 'Port or socket required')};
            }
            if ((is_page || (key === 'to')) && ((this.fresh.to_remote === '') || (this.fresh.to === '') || this.to_says.bad)) {
                return {ok: false, why: this.to_says.bad ? this.to_says.text : ((this.fresh.to_remote === '') ? 'Machine required' : 'Port or socket required')};
            }
            return {ok: true, why: ''};
        },
        ready: function () {
            const fresh = this.fresh;
            return (fresh.from_remote !== '') && (fresh.to_remote !== '') && (fresh.from !== '') && (fresh.to !== '') && (this.from_says.bad === false) && (this.to_says.bad === false);
        },
        to_title: function () {
            if (this.fresh.to_remote === HERE) {
                return 'serviceman host';
            }
            return (this.fresh.to_remote === '') ? 'none' : this.title_of(this.fresh.to_remote);
        },
        // Where it comes out, as it is said back: a socket of serviceman's own by its whole path
        to_text: function () {
            const end = (this.fresh.to_remote === HERE) ? forward_here_parse(this.fresh.to) : null;
            return ((end === null) || (typeof end === 'string')) ? this.fresh.to : forward_end_text(end, this.state_folder);
        },
        check_rows: function () {
            return [
                {key: 'from', step: 0, title: 'From', icon: form_icons.machine, text: `${this.from_title}, ${this.fresh.from || 'none'}`},
                {key: 'to', step: 1, title: 'To', icon: form_icons.port, text: `${this.to_title}, ${this.to_text || 'none'}`},
            ];
        },
        // The same on one page, a value a line: [{key, name, icon, value, mono}]
        sum_rows: function () {
            const label = this.fresh.label || this.label_auto;
            return [
                {key: 'label', name: 'Label', icon: form_icons.label, value: label || 'none', mono: (label !== '')},
                {key: 'from', name: 'From', icon: form_icons.machine, value: (this.fresh.from_remote === '') ? 'none' : this.from_title, mono: false},
                {key: 'from_end', name: end_name(this.fresh.from), icon: form_icons.port, value: this.fresh.from || 'none', mono: (this.fresh.from !== '')},
                {key: 'to', name: 'To', icon: form_icons.machine, value: this.to_title, mono: false},
                {key: 'to_end', name: end_name(this.fresh.to), icon: form_icons.port, value: this.to_text || 'none', mono: (this.to_text !== '')},
            ];
        },
        // Both ends on one machine: its agent joins them, and nothing goes through serviceman
        one_machine: function () {
            return (this.fresh.from_remote !== '') && (this.fresh.from_remote === this.fresh.to_remote);
        },
        // The label a forward gets when none is typed: the socket's name, or the machine and port;
        // '' until one of them is there
        label_auto: function () {
            const from = this.fresh.from;
            const socket = /([A-Za-z0-9_-]+)(\.sock)?$/.exec(from.startsWith('/') || from.startsWith('~/') ? from : '');
            if (socket !== null) {
                return socket[1].toLowerCase();
            }
            const port = /(\d+)$/.exec(from);
            if ((this.fresh.from_remote === '') || (port === null)) {
                return '';
            }
            return `${this.fresh.from_remote}-${port[1]}`.toLowerCase().replace(/[^a-z0-9_-]/g, '-');
        },
    },
    methods: {
        title_of: function (name) {
            return remote_title_of(this.machines, name);
        },
        // One forward written, new or the one being edited, which may have been renamed
        write: async function () {
            if (this.ready === false) {
                this.report(this.step_ok.why, true);
                return;
            }
            const fresh = Object.assign({}, this.fresh, {label: (this.fresh.label === '') ? this.label_auto : this.fresh.label});
            const from = forward_end_parse(fresh.from_remote, fresh.from);
            const to = (fresh.to_remote === HERE) ? forward_here_parse(fresh.to) : forward_end_parse(fresh.to_remote, fresh.to);
            if (typeof from === 'string') {
                this.report(`From: ${from}`, true);
                return;
            }
            if (typeof to === 'string') {
                this.report(`To: ${to}`, true);
                return;
            }
            if (to.host !== undefined) {
                this.report('To: loopback only', true);
                return;
            }
            const editing = this.editing;
            this.busy = true;
            this.report('', false);
            const problem = await forwards_write(function (forwards) {
                const at = forwards.findIndex(v => label_of(v) === ((editing === null) ? fresh.label : editing));
                const kept = ((at === -1) || (editing === null)) ? false : (forwards[at].off === true);
                // One that is part of a program or a database server stays its part, changed here
                // or on its page
                const service = ((at === -1) || (editing === null)) ? undefined : forwards[at].service;
                const database = ((at === -1) || (editing === null)) ? undefined : forwards[at].database;
                // A database server's public port keeps its TLS and who it lets in, set on its page
                const tls = ((at === -1) || (editing === null)) ? undefined : forwards[at].tls;
                const allow = ((at === -1) || (editing === null)) ? undefined : forwards[at].allow;
                const forward = Object.assign({label: fresh.label}, (service === undefined) ? {} : {service}, (database === undefined) ? {} : {database}, {from, to}, (tls === undefined) ? {} : {tls}, (allow === undefined) ? {} : {allow}, kept ? {off: true} : {});
                if ((editing === null) || (at === -1)) {
                    forwards.push(forward);
                    return;
                }
                forwards[at] = forward;
            });
            this.busy = false;
            if (problem !== null) {
                this.report(problem, true);
                return;
            }
            this.editing = fresh.label;
            this.report('saved', false);
            this.$emit('saved', fresh.label);
        },
        step_go: function (index) {
            if ((index > this.step) && (this.step_ok.ok === false)) {
                return;
            }
            this.step = index;
        },
        report: function (note, bad) {
            this.note = note;
            this.bad = bad;
        },
    },
    mounted: function () {
        if (this.forward === null) {
            this.$refs.first.focus({preventScroll: true});
        }
    },
};

// What one end comes to as typed, or what is wrong with it; listens for the end that answers,
// which is the loopback's alone
function end_says(remote, text, listens)
{
    if (text === '') {
        return {text: listens ? 'Loopback only' : '3100, 10.0.0.5:3100, /run/app.sock', bad: false};
    }
    const forward_end = forward_end_parse(remote, text);
    if (typeof forward_end === 'string') {
        return {text: forward_end, bad: true};
    }
    if (forward_end.socket !== undefined) {
        return {text: listens ? 'Agent user only' : '', bad: false};
    }
    if (forward_end.host !== undefined) {
        return listens ? {text: 'Loopback only', bad: true} : {text: '', bad: false};
    }
    return {text: `127.0.0.1:${forward_end.port}`, bad: false};
}

// The same of an end on serviceman itself: where the socket lands on the host, or the port
function here_says(text, folder)
{
    if (text === '') {
        return {text: `Loopback port, or socket in ${folder}/`, bad: false};
    }
    const forward_end = forward_here_parse(text);
    if (typeof forward_end === 'string') {
        return {text: forward_end, bad: true};
    }
    if (forward_end.socket !== undefined) {
        return {text: `${folder}/${forward_end.socket}, owner only`, bad: false};
    }
    return {text: `127.0.0.1:${forward_end.port}`, bad: false};
}

// Whether a forward on one machine would dial where it listens itself, each connection opening
// one more: the same socket file, or the same port on its loopback
function end_loops(from, to)
{
    if ((typeof from === 'string') || (typeof to === 'string')) {
        return false;
    }
    if (from.socket !== undefined) {
        return (from.socket === to.socket);
    }
    const loopback = (from.host === undefined) || (from.host === '127.0.0.1') || (from.host === 'localhost');
    return loopback && (to.port !== undefined) && (from.port === to.port);
}

// What an end is called in the summary
function end_name(text)
{
    if (text === '') {
        return 'Port';
    }
    return (text.includes('/') || text.endsWith('.sock')) ? 'Socket' : (text.includes(':') ? 'Address' : 'Port');
}

// The picker's value for serviceman itself, a name no machine is given in practice: machines
// are named in words, and the empty value is "a machine…"
const HERE = ':here';

// What the form starts from: nothing, or the forward's two ends as they are typed
function fresh_from(forward)
{
    if (forward === null) {
        return {label: '', from_remote: '', from: '', to_remote: '', to: ''};
    }
    return {label: forward.label, from_remote: forward.from.remote, from: forward_end_text(forward.from), to_remote: forward.to.here ? HERE : forward.to.remote, to: forward_end_text(forward.to)};
}

// A forward as the config file has it: one written before labels carries `name`
function label_of(forward)
{
    return (forward.label === undefined) ? forward.name : forward.label;
}

export default forward_form;
