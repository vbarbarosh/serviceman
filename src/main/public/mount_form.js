import folder_field from './folder_field.js';
import folder_found_said from './folder_found_said.js';
import mounts_write from './mounts_write.js';
import remote_fs_base from './remote_fs_base.js';
import remote_title_of from './remote_title_of.js';
import state_folder_of from './state_folder_of.js';
import step_frame from './step_frame.js';

// A mount's folder, where it appears, what may be done there and its label: a new one's, step by
// step, or one there is, changed on its own page.
//
//     mount    the mount changed, as the status has it; null for a new one
//
// Emits: saved(label), once it is written; cancel
const mount_form = {
    template: `
<step-frame :says="((mount === null) ? 'A folder of one machine, mounted on another.' : '')" :steps="steps" :step="step" :mode="mode_now" :switchable="(mount === null)" :can_next="step_ok.ok" :next_title="step_ok.why" :busy="busy" :create_label="((mount === null) ? 'Mount' : 'Save')" @step="step_go" @mode="mode = $event" @typed="report('', false)" @cancel="$emit('cancel')" @create="write">
    <template #from>
        <div class="sf-end" :class="{on: (mode_now === 'steps')}">
            <div class="sf-field">
                <label for="mnt-from-machine">Machine</label>
                <select id="mnt-from-machine" ref="first" v-model="fresh.from_remote">
                    <option value="">a machine…</option>
                    <option :value="here_value">this host, serviceman's {{ state_folder }}/</option>
                    <option v-for="item of machine_options" :key="item.value" :value="item.value">{{ item.label }}</option>
                </select>
                <p v-if="(machine_options.length === 0)" class="sf-hint warn">No machine yet. A folder is mounted on one of them: add a remote first.</p>
            </div>
            <div class="sf-field">
                <label for="mnt-from">Folder</label>
                <input v-if="(fresh.from_remote === here_value)" id="mnt-from" v-model.trim="fresh.from" class="sf-mono" :placeholder="from_hint" spellcheck="false" @keyup.enter="write">
                <folder-field v-else id="mnt-from" v-model="fresh.from" :base="base_of(fresh.from_remote)" :where="title_of(fresh.from_remote)" none_says="nothing is mounted until it is there" use_row class="sf-mono" :placeholder="from_hint" @found="from_found = $event" @enter="write"/>
                <p class="sf-hint" :class="{bad: from_says.bad, warn: from_says.warn}">{{ from_says.text }}</p>
            </div>
        </div>
    </template>
    <template #to>
        <div :class="{'sf-flow': (mode_now === 'steps')}">
            <template v-if="(mode_now === 'steps')">
            <div class="sf-end">
                <div class="sf-field"><span class="sf-label">Machine</span><span class="sf-end-value words">{{ from_title }}</span></div>
                <div class="sf-field"><span class="sf-label">Folder</span><span class="sf-end-value">{{ fresh.from || '—' }}</span></div>
            </div>
            <span class="sf-arrow" aria-hidden="true"><svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M9 6l6 6-6 6"/></svg></span>
            </template>
            <div class="sf-end" :class="{on: (mode_now === 'steps')}">
                <div class="sf-field">
                    <label for="mnt-to-machine">Machine</label>
                    <select id="mnt-to-machine" v-model="fresh.to_remote">
                        <option value="">a machine…</option>
                        <option v-for="item of machine_options" :key="item.value" :value="item.value">{{ item.label }}</option>
                    </select>
                </div>
                <div class="sf-field">
                    <label for="mnt-to">Folder</label>
                    <folder-field id="mnt-to" v-model="fresh.to" :base="base_of(fresh.to_remote)" :where="title_of(fresh.to_remote)" none_says="it will be made" use_row empty :own="to_own" full class="sf-mono" placeholder="/mnt/photos" @found="to_found = $event" @enter="write"/>
                    <p class="sf-hint" :class="{bad: to_says.bad, warn: to_says.warn}">{{ to_says.text }}</p>
                </div>
            </div>
        </div>
        <div class="sf-inline">
            <b>On {{ (fresh.to_remote === '') ? 'that machine' : title_of(fresh.to_remote) }} it is</b>
            <span class="seg" role="radiogroup" aria-label="What the machine it is mounted on may do">
                <button type="button" role="radio" :class="{on: (fresh.mode === 'rw')}" :aria-checked="(fresh.mode === 'rw')" title="files are written, renamed and removed there" @click="fresh.mode = 'rw'">read and write</button>
                <button type="button" role="radio" :class="{on: (fresh.mode === 'ro')}" :aria-checked="(fresh.mode === 'ro')" title="nothing there may change it" @click="fresh.mode = 'ro'">read only</button>
            </span>
        </div>
    </template>
    <template #check>
        <div v-if="(mode_now === 'steps')" class="check-rows">
            <div class="check-row">
                <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M3 6.5A1.5 1.5 0 0 1 4.5 5H9l2 2h8.5A1.5 1.5 0 0 1 21 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5z"/></svg>
                <span class="cr-text"><span>{{ (summary === null) ? 'Pick both machines and both folders.' : summary }}</span></span>
                <button type="button" class="link" @click="step = 0">Change</button>
            </div>
        </div>
        <div class="sf-field">
            <label for="mnt-label">Label</label>
            <input id="mnt-label" v-model.trim="fresh.label" class="sf-mono" :placeholder="(label_auto || 'photos')" maxlength="100" spellcheck="false" @keyup.enter="write">
            <p class="sf-hint">any text, one a mount; left empty, the one shown</p>
        </div>
    </template>
    <template #summary>
        <p class="sum-line"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M3 12V4h8l10 10-8 8z"/><circle cx="7.5" cy="8.5" r="1.5"/></svg><span class="mono">{{ fresh.label || label_auto || 'not named yet' }}</span></p>
        <p class="sum-line"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M3 6.5A1.5 1.5 0 0 1 4.5 5H9l2 2h8.5A1.5 1.5 0 0 1 21 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5z"/></svg><span>{{ (summary === null) ? 'Pick both machines and both folders.' : summary }}</span></p>
    </template>
    <template #note>
        <span :class="(bad ? 'bad' : 'muted')">{{ note }}</span>
    </template>
</step-frame>
`,
    components: {'folder-field': folder_field, 'step-frame': step_frame},
    props: {
        mount: {type: Object, default: null},
        state: {type: Object, required: true},
    },
    emits: ['cancel', 'saved'],
    data: function () {
        // `editing` is the label the mount changed has in the config, null for a new one;
        // `here_value` is serviceman itself in the picker; `from_found` and `to_found` are what is
        // at each folder, once its field has looked
        return {fresh: fresh_from(this.mount), from_found: null, to_found: null, editing: (this.mount === null) ? null : this.mount.label, step: 0, mode: 'steps', note: '', bad: false, busy: false, here_value: HERE};
    },
    computed: {
        machines: function () {
            return this.state.remotes;
        },
        machine_options: function () {
            return this.machines.map(v => ({value: v.name, label: `${this.title_of(v.name)}${(v.phase === 'online') ? '' : ' · offline'}`}));
        },
        // The state dir as its owner sees it beside the config: data/ under bin/run
        state_folder: function () {
            return state_folder_of(this.state);
        },
        // The machine the folder is on, as the next step says it back
        from_title: function () {
            if (this.fresh.from_remote === HERE) {
                return 'this host';
            }
            return (this.fresh.from_remote === '') ? '—' : this.title_of(this.fresh.from_remote);
        },
        // Where the mount changed is now, '' for a new one and once another machine is picked
        to_own: function () {
            return ((this.mount !== null) && (this.mount.to.remote === this.fresh.to_remote)) ? this.mount.to.path : '';
        },
        from_hint: function () {
            return (this.fresh.from_remote === HERE) ? '. for the whole, or logs' : '~/Pictures or /srv/media';
        },
        from_says: function () {
            const text = this.fresh.from;
            if (this.fresh.from_remote === HERE) {
                if (text === '') {
                    return {text: `a folder of ${this.state_folder}/, or . for the whole of it`, bad: false};
                }
                if ((text !== '.') && ((text.startsWith('/') || text.startsWith('~')) || text.split('/').some(v => (v === '') || (v === '.') || (v === '..')))) {
                    return {text: `a folder inside ${this.state_folder}/, written from it, never through ..`, bad: true};
                }
                return {text: (text === '.') ? `the whole of ${this.state_folder}/` : `${this.state_folder}/${text}`, bad: false};
            }
            if (text === '') {
                return {text: 'its path there, from / or ~/', bad: false};
            }
            if (((text.startsWith('/') || text.startsWith('~/') || (text === '~')) === false) || (text === '/')) {
                return {text: "a folder from / or ~/ (~ is the agent's user's home), never the whole disk", bad: true};
            }
            const found = folder_found_said(this.from_found, text, 'nothing is mounted until it is there');
            if (found !== null) {
                return {text: found.text, bad: (found.tone === 'bad'), warn: (found.tone === 'warn')};
            }
            return {text: `${text} on ${(this.fresh.from_remote === '') ? 'that machine' : this.title_of(this.fresh.from_remote)}, and nothing outside it`, bad: false};
        },
        to_says: function () {
            const text = this.fresh.to;
            if ((this.fresh.to_remote !== '') && (this.fresh.to_remote === this.fresh.from_remote)) {
                return {text: 'the same machine as the folder: pick another', bad: true};
            }
            if (text === '') {
                return {text: 'an empty folder there, or one to be made, like /mnt/photos', bad: false};
            }
            if ((text.startsWith('/') === false) || text.endsWith('/') || (text.split('/').length < 3)) {
                return {text: 'a full path one level below the top at least, like /mnt/photos', bad: true};
            }
            const found = folder_found_said(this.to_found, text, '');
            if (found !== null) {
                return {text: found.text, bad: (found.tone === 'bad'), warn: (found.tone === 'warn')};
            }
            return {text: `mounted at ${text}; a folder with files of its own is left as it is`, bad: false};
        },
        // A change is one page; a new one step by step, or one page
        mode_now: function () {
            return (this.mount === null) ? this.mode : 'page';
        },
        // From, To, then Check, which on one page is its label alone
        steps: function () {
            const check = (this.mode_now === 'steps') ? {name: 'Check', question: 'Check, then mount it', says: 'What it does, and the label it is shown by.', answer: ''} : {name: 'Label', question: 'What is it called?', says: 'The label it is shown by.', answer: this.fresh.label || this.label_auto};
            return [
                {key: 'from', name: 'From', question: 'Which folder, on which machine?', says: 'The folder of one machine, mounted on another.', answer: (this.fresh.from === '') ? '' : `${this.from_title} ${this.fresh.from}`},
                {key: 'to', name: 'To', question: 'Where does it appear?', says: 'The folder of one machine, mounted on another.', answer: (this.fresh.to === '') ? '' : this.fresh.to},
                Object.assign({key: 'check'}, check),
            ];
        },
        // What the open step wants before Next: both halves of its end, and nothing said wrong
        step_ok: function () {
            const key = this.steps[Math.min(this.step, this.steps.length - 1)].key;
            const is_page = (this.mode_now === 'page');
            if ((is_page || (key === 'from')) && ((this.fresh.from_remote === '') || (this.fresh.from === '') || this.from_says.bad)) {
                return {ok: false, why: this.from_says.bad ? this.from_says.text : 'Its machine and its folder first'};
            }
            if ((is_page || (key === 'to')) && ((this.fresh.to_remote === '') || (this.fresh.to === '') || this.to_says.bad)) {
                return {ok: false, why: this.to_says.bad ? this.to_says.text : 'Where it appears first'};
            }
            return {ok: true, why: ''};
        },
        ready: function () {
            const fresh = this.fresh;
            return (fresh.from_remote !== '') && (fresh.to_remote !== '') && (fresh.from !== '') && (fresh.to !== '') && (this.from_says.bad === false) && (this.to_says.bad === false);
        },
        summary: function () {
            if (this.ready === false) {
                return null;
            }
            const fresh = this.fresh;
            const what = (fresh.from_remote === HERE) ? this.from_says.text : `${fresh.from} on ${this.title_of(fresh.from_remote)}`;
            return `${what} shows up at ${fresh.to} on ${this.title_of(fresh.to_remote)}, ${(fresh.mode === 'rw') ? 'read-write' : 'read-only'}.`;
        },
        // The label a mount gets when none is typed: the folder's last name, or data for the
        // state dir whole; '' until there is a folder
        label_auto: function () {
            const from = this.fresh.from;
            if (from === '') {
                return '';
            }
            if (this.fresh.from_remote === HERE) {
                return (from === '.') ? `serviceman ${this.state_folder}` : `serviceman ${from}`;
            }
            const last = from.replace(/\/+$/, '').split('/').pop();
            return ((last === '') || (last === '~')) ? 'home' : last;
        },
    },
    methods: {
        title_of: function (name) {
            return remote_title_of(this.machines, name);
        },
        base_of: function (name) {
            return remote_fs_base(name);
        },
        // One mount written, new or the one being edited, which may have been renamed
        write: async function () {
            if (this.ready === false) {
                this.report(this.step_ok.why, true);
                return;
            }
            const fresh = Object.assign({}, this.fresh, {label: (this.fresh.label === '') ? this.label_auto : this.fresh.label});
            const from = (fresh.from_remote === HERE) ? {here: true, path: fresh.from} : {remote: fresh.from_remote, path: fresh.from};
            const editing = this.editing;
            this.busy = true;
            this.report('', false);
            const problem = await mounts_write(function (mounts) {
                const at = mounts.findIndex(v => v.label === ((editing === null) ? fresh.label : editing));
                const kept = ((at === -1) || (editing === null)) ? false : (mounts[at].off === true);
                const mount = Object.assign({label: fresh.label, from, to: {remote: fresh.to_remote, path: fresh.to}, mode: fresh.mode}, kept ? {off: true} : {});
                if ((editing === null) || (at === -1)) {
                    mounts.push(mount);
                    return;
                }
                mounts[at] = mount;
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
        if (this.mount === null) {
            this.$refs.first.focus({preventScroll: true});
        }
    },
};

// The picker's value for serviceman itself: machines are named in words, and the empty value
// is "a machine…"
const HERE = ':here';

// What the form starts from: nothing, or the mount as it is typed
function fresh_from(mount)
{
    if (mount === null) {
        return {label: '', from_remote: '', from: '', to_remote: '', to: '', mode: 'ro'};
    }
    return {label: mount.label, from_remote: mount.from.here ? HERE : mount.from.remote, from: mount.from.path, to_remote: mount.to.remote, to: mount.to.path, mode: mount.mode};
}

export default mount_form;
