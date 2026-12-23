import forward_end_parse from './forward_end_parse.js';
import forward_end_text from './forward_end_text.js';
import forward_here_parse from './forward_here_parse.js';
import forwards_write from './forwards_write.js';
import machine_icons from './machine_icons.js';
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
<step-frame :title="((forward === null) ? 'New forward' : '')" :steps="steps" :step="step" :mode="mode_now" :switchable="(forward === null)" :can_next="step_ok.ok" :next_title="step_ok.why" :busy="busy" :create_label="((forward === null) ? 'Add the forward' : 'Save')" @step="step_go" @mode="mode = $event" @typed="report('', false)" @cancel="$emit('cancel')" @create="write">
    <template #from>
        <div class="sf-end" :class="{on: (mode_now === 'steps')}">
            <span class="sf-end-head"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true" v-html="machine_icon(fresh.from_remote)"/><select ref="first" v-model="fresh.from_remote" aria-label="The machine the service is on">
                <option value="">a machine…</option>
                <option v-for="item of machine_options" :key="item.value" :value="item.value">{{ item.label }}</option>
            </select></span>
            <span class="muted">what listens there</span>
            <div class="sf-field">
                <label for="fwd-from">Port, address or socket</label>
                <input id="fwd-from" v-model.trim="fresh.from" class="sf-mono" placeholder="3100" spellcheck="false" title="A port on its loopback (3100), an address it reaches (10.0.0.5:3100), or a socket file (/run/app.sock)" @keyup.enter="write">
                <p class="sf-hint" :class="{bad: from_says.bad}">{{ from_says.text }}</p>
            </div>
        </div>
    </template>
    <template #to>
        <div :class="{'sf-flow': (mode_now === 'steps')}">
            <template v-if="(mode_now === 'steps')">
            <div class="sf-end">
                <span class="sf-end-head"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true" v-html="machine_icon(fresh.from_remote)"/>{{ fresh.from_remote || 'no machine yet' }}</span>
                <span class="muted">what listens there</span>
                <div class="sf-field"><span class="sf-label">Port, address or socket</span><span class="sf-end-value">{{ fresh.from || '—' }}</span></div>
            </div>
            <span class="sf-arrow" aria-hidden="true"><svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M9 6l6 6-6 6"/></svg></span>
            </template>
            <div class="sf-end" :class="{on: (mode_now === 'steps')}">
                <span class="sf-end-head"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true" v-html="machine_icon(fresh.to_remote)"/><select v-model="fresh.to_remote" aria-label="The machine it shows up on">
                    <option value="">a machine…</option>
                    <option :value="here_value">this host, where serviceman runs</option>
                    <option v-for="item of machine_options" :key="item.value" :value="item.value">{{ item.label }}</option>
                </select></span>
                <span class="muted">where it comes out, on its loopback only</span>
                <div class="sf-field">
                    <label for="fwd-to">Port or socket</label>
                    <input id="fwd-to" v-model.trim="fresh.to" class="sf-mono" :placeholder="to_hint.placeholder" spellcheck="false" :title="to_hint.title" @keyup.enter="write">
                    <p class="sf-hint" :class="{bad: to_says.bad}">{{ to_says.text }}</p>
                </div>
            </div>
        </div>
    </template>
    <template #check>
        <div v-if="(mode_now === 'steps')" class="check-rows">
            <div class="check-row">
                <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M4 12h16M14 6l6 6-6 6"/></svg>
                <span class="cr-text"><span>{{ (summary === null) ? 'Pick both machines and what to bring.' : summary }}</span></span>
                <button type="button" class="link" @click="step = 0">Change</button>
            </div>
        </div>
        <div class="sf-field">
            <label for="fwd-label">Label</label>
            <input id="fwd-label" v-model.trim="fresh.label" class="sf-mono" :placeholder="label_auto" maxlength="100" spellcheck="false" @keyup.enter="write">
            <p class="sf-hint">any text, one a forward; left empty, the one shown</p>
        </div>
    </template>
    <template #summary>
        <p class="sum-line"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M3 12V4h8l10 10-8 8z"/><circle cx="7.5" cy="8.5" r="1.5"/></svg><span class="mono">{{ fresh.label || label_auto || 'not named yet' }}</span></p>
        <p class="sum-line"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M4 12h16M14 6l6 6-6 6"/></svg><span>{{ (summary === null) ? 'Pick both machines and what to bring.' : summary }}</span></p>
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
        // How the Canvas draws each machine, by its name
        kinds: function () {
            const machines = ((this.state.canvas === undefined) || (this.state.canvas === null)) ? [] : this.state.canvas.machines;
            return Object.fromEntries(machines.map(v => [v.name, v.kind]));
        },
        machine_options: function () {
            return this.machines.map(v => ({value: v.name, label: (v.phase === 'online') ? v.name : `${v.name} · offline`}));
        },
        // Each end as typed, said back in words under its box
        from_says: function () {
            return end_says(this.fresh.from_remote, this.fresh.from, this.title_of(this.fresh.from_remote), false);
        },
        // The folder a socket of serviceman's own lands in, as its owner sees it beside the
        // config: data/ under bin/run
        state_folder: function () {
            return state_folder_of(this.state);
        },
        // What the box under the picker asks for: on serviceman itself a path inside its state dir
        to_hint: function () {
            if (this.fresh.to_remote === HERE) {
                return {placeholder: 'sockets/loki.sock or 3100', label: 'A socket file in serviceman\'s state dir, or a port on its loopback', title: 'A socket file inside serviceman\'s state dir, written from it (sockets/loki.sock), or a port on its loopback'};
            }
            return {placeholder: '~/loki.sock or 3100', label: 'A socket file or a port there', title: 'A socket file there (~/ is the agent\'s user\'s home), or a port on its loopback'};
        },
        to_says: function () {
            if (this.fresh.to_remote === HERE) {
                return here_says(this.fresh.to, this.state_folder);
            }
            const says = end_says(this.fresh.to_remote, this.fresh.to, this.title_of(this.fresh.to_remote), true);
            if ((says.bad === false) && this.one_machine && end_loops(forward_end_parse(this.fresh.from_remote, this.fresh.from), forward_end_parse(this.fresh.to_remote, this.fresh.to))) {
                return {text: 'where the service is: each connection would reach itself; pick another', bad: true};
            }
            return says;
        },
        // A change is one page; a new one step by step, or one page
        mode_now: function () {
            return (this.forward === null) ? this.mode : 'page';
        },
        // From, To, then Check, which on one page is its label alone
        steps: function () {
            const check = (this.mode_now === 'steps') ? {name: 'Check', question: 'Check, then add it', says: 'What it does, and the label it is shown by.', answer: ''} : {name: 'Label', question: 'What is it called?', says: 'The label it is shown by.', answer: this.fresh.label || this.label_auto};
            return [
                {key: 'from', name: 'From', question: 'What to bring over?', says: 'A port or a socket of one machine, brought to another, as ssh -L does.', answer: (this.fresh.from === '') ? '' : `${this.fresh.from_remote} ${this.fresh.from}`},
                {key: 'to', name: 'To', question: 'Where does it come out?', says: 'A port or a socket of one machine, brought to another, as ssh -L does.', answer: (this.fresh.to === '') ? '' : this.fresh.to},
                Object.assign({key: 'check'}, check),
            ];
        },
        // What the open step wants before Next: both halves of its end, and nothing said wrong
        step_ok: function () {
            const key = this.steps[Math.min(this.step, this.steps.length - 1)].key;
            const is_page = (this.mode_now === 'page');
            if ((is_page || (key === 'from')) && ((this.fresh.from_remote === '') || (this.fresh.from === '') || this.from_says.bad)) {
                return {ok: false, why: this.from_says.bad ? this.from_says.text : 'Its machine and its port or socket first'};
            }
            if ((is_page || (key === 'to')) && ((this.fresh.to_remote === '') || (this.fresh.to === '') || this.to_says.bad)) {
                return {ok: false, why: this.to_says.bad ? this.to_says.text : 'Where it comes out first'};
            }
            return {ok: true, why: ''};
        },
        ready: function () {
            const fresh = this.fresh;
            return (fresh.from_remote !== '') && (fresh.to_remote !== '') && (fresh.from !== '') && (fresh.to !== '') && (this.from_says.bad === false) && (this.to_says.bad === false);
        },
        // The whole forward in one sentence, once both ends are there
        summary: function () {
            if (this.ready === false) {
                return null;
            }
            const fresh = this.fresh;
            const to = (fresh.to_remote === HERE) ? forward_end_text(forward_here_parse(fresh.to), this.state_folder) : fresh.to;
            const said = `A connection to ${end_words(to)} on ${(fresh.to_remote === HERE) ? 'this host' : this.title_of(fresh.to_remote)} reaches ${end_words(fresh.from)} on ${this.title_of(fresh.from_remote)}`;
            return this.one_machine ? `${said}: its agent joins the two itself, and serviceman carries none of it.` : `${said}.`;
        },
        // Both ends on one machine: its agent joins them, and nothing goes through serviceman
        one_machine: function () {
            return (this.fresh.from_remote !== '') && (this.fresh.from_remote === this.fresh.to_remote);
        },
        // The label a forward gets when none is typed: the socket's name, or the machine and port
        label_auto: function () {
            const from = this.fresh.from;
            const socket = /([A-Za-z0-9_-]+)(\.sock)?$/.exec(from.startsWith('/') || from.startsWith('~/') ? from : '');
            if (socket !== null) {
                return socket[1].toLowerCase();
            }
            const port = /(\d+)$/.exec(from);
            if ((this.fresh.from_remote === '') || (port === null)) {
                return 'loki';
            }
            return `${this.fresh.from_remote}-${port[1]}`.toLowerCase().replace(/[^a-z0-9_-]/g, '-');
        },
    },
    methods: {
        // A machine's icon as the Canvas draws it; serviceman's own host as a home computer
        machine_icon: function (name) {
            if (name === this.here_value) {
                return machine_icons.home;
            }
            return machine_icons[this.kinds[name]] || machine_icons.server;
        },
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
                this.report(`from: ${from}`, true);
                return;
            }
            if (typeof to === 'string') {
                this.report(`shows up on: ${to}`, true);
                return;
            }
            if (to.host !== undefined) {
                this.report('shows up on: a port or a socket on that machine — it listens on its loopback, not on an address', true);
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

// One end as typed, in words: what it is and where, or what is wrong with it
function end_says(remote, text, title, listens)
{
    if (text === '') {
        return {text: listens ? 'a socket file or a port there' : 'a port, an address or a socket there', bad: false};
    }
    const forward_end = forward_end_parse(remote, text);
    if (typeof forward_end === 'string') {
        return {text: forward_end, bad: true};
    }
    const machine = (remote === '') ? 'that machine' : title;
    if (forward_end.socket !== undefined) {
        return {text: listens ? `a socket file on ${machine}, only its agent's user may open it` : `the socket file ${forward_end.socket} on ${machine}`, bad: false};
    }
    if (forward_end.host !== undefined) {
        return listens ? {text: 'a port or a socket here: it listens on its loopback, not on an address', bad: true} : {text: `${forward_end.host}:${forward_end.port}, as ${machine} reaches it`, bad: false};
    }
    return {text: `port ${forward_end.port} on the loopback of ${machine}`, bad: false};
}

// Where it shows up on serviceman itself, as typed, in words: where the socket lands on the
// host, or the port, or what is wrong with it
function here_says(text, folder)
{
    if (text === '') {
        return {text: `a socket file in serviceman's state dir, ${folder}/, or a port on its loopback`, bad: false};
    }
    const forward_end = forward_here_parse(text);
    if (typeof forward_end === 'string') {
        return {text: forward_end, bad: true};
    }
    if (forward_end.socket !== undefined) {
        return {text: `the socket file ${folder}/${forward_end.socket}, 0600, for the owner of ${folder}/`, bad: false};
    }
    return {text: `port ${forward_end.port} on serviceman's own loopback — under docker, inside its container`, bad: false};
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

// An end as typed, in words: a bare number is a port, the rest reads as it is
function end_words(text)
{
    if (/^\d+$/.test(text)) {
        return `port ${text}`;
    }
    return text;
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
