import machine_tile from '../../machine_tile.js';
import step_frame from '../../step_frame.js';

const PASSPHRASE_MIN = 16;
const RE_NAME = /^[a-z0-9][a-z0-9-]{0,39}$/;

// A new encrypted volume, step by step: the machine that keeps it, its name and the folder it
// opens at, its size and the passphrase that opens it, typed twice and kept nowhere.
//
//     machines    [{name, title, user, tile, why}]: tile draws it (machine_tile), why says why
//                 it can have no volume now, or ''; one machine alone is not asked about
//     key_safe    whether a passphrase may leave this page: over https, or to this computer
//     from        the form as it was when the machine refused it, or null for a new one
//     said        what the machine said then
//
// Emits: make({machine, name, target, size, passphrase}), cancel
const volume_form = {
    template: `
<step-frame says="Data kept on a machine for docker, which outlives the containers that use it." :steps="steps" :step="step" :mode="mode" :can_next="step_ok.ok" :next_title="step_ok.why" create_label="Make the volume" @step="step_go" @mode="mode = $event" @typed="note = ''" @cancel="$emit('cancel')" @create="make">
    <template #where>
        <div class="machine-cards" role="radiogroup" aria-label="The machine that keeps it">
            <machine-tile v-for="item of tiles" :key="item.value" :item="item" :on="(item.value === fresh.machine)" :disabled="item.away" :title="item.why" @click="fresh.machine = item.value"/>
        </div>
    </template>
    <template #name>
        <div class="sf-fields">
            <div class="sf-field">
                <label for="vol-new-name">Name</label>
                <input id="vol-new-name" v-model.trim="fresh.name" class="sf-mono" placeholder="notes" maxlength="40" spellcheck="false" autocomplete="off">
                <p class="sf-hint">Small letters, digits and hyphens; its file is <code>/var/lib/serviceman/volumes/{{ fresh.name || 'notes' }}.img</code></p>
            </div>
            <div class="sf-field">
                <label for="vol-new-target">Folder</label>
                <input id="vol-new-target" v-model.trim="fresh.target" class="sf-mono" :placeholder="target_of('notes')" spellcheck="false" autocomplete="off" @input="target_typed = true">
                <p class="sf-hint">In {{ owner }}'s home, where it opens. Files already there are copied in, and the plain folder is kept beside it for you to delete.</p>
            </div>
        </div>
    </template>
    <template #key>
        <div class="sf-fields">
            <div class="sf-field">
                <label for="vol-new-size">Size</label>
                <input id="vol-new-size" v-model.trim="fresh.size" class="sf-mono" placeholder="10G" spellcheck="false" autocomplete="off">
                <p class="sf-hint">At least 64M; it takes on the disk only what is written, and grows later.</p>
            </div>
            <div class="sf-field">
                <label for="vol-new-passphrase">Passphrase</label>
                <input id="vol-new-passphrase" v-model="fresh.passphrase" type="password" autocomplete="new-password">
                <p class="sf-hint">At least {{ PASSPHRASE_MIN }} characters. It is kept nowhere: you type it at every Open, after every restart of the machine. Lost, the volume cannot be opened by anyone.</p>
            </div>
            <div class="sf-field">
                <label for="vol-new-again">The passphrase again</label>
                <input id="vol-new-again" v-model="fresh.again" type="password" autocomplete="new-password">
                <p v-if="((fresh.again !== '') && (fresh.again !== fresh.passphrase))" class="sf-hint bad">The two differ.</p>
            </div>
            <p v-if="(key_safe === false)" class="alert">{{ KEY_SAID }}.</p>
        </div>
    </template>
    <template #check>
        <div class="check-rows">
            <div v-for="line of lines" :key="line.key" class="check-row">
                <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" v-html="line.icon"/>
                <span class="cr-text"><span>{{ line.text }}</span><span class="muted">{{ line.note }}</span></span>
                <button type="button" class="link" @click="step = steps.findIndex(v => (v.key === line.key))">Change</button>
            </div>
        </div>
    </template>
    <template #summary>
        <p v-for="line of lines" :key="line.key" class="sum-line"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" v-html="line.icon"/><span>{{ line.text }}</span></p>
    </template>
    <template #note>
        <span class="bad">{{ note }}</span>
    </template>
</step-frame>
`,
    components: {'machine-tile': machine_tile, 'step-frame': step_frame},
    props: {
        machines: {type: Array, required: true},
        key_safe: {type: Boolean, required: true},
        from: {type: Object, default: null},
        said: {type: String, default: ''},
    },
    emits: ['cancel', 'make'],
    data: function () {
        const free = this.machines.find(v => (v.why === ''));
        const fresh = {machine: (free === undefined) ? '' : free.name, name: '', target: '', size: '10G', passphrase: '', again: ''};
        // target_typed: the folder follows the name and the machine until it is typed in
        return {
            PASSPHRASE_MIN,
            KEY_SAID,
            fresh: (this.from === null) ? fresh : Object.assign(fresh, this.from, {again: this.from.passphrase}),
            target_typed: (this.from !== null),
            step: 0,
            mode: (this.from === null) ? 'steps' : 'page',
            note: this.said,
        };
    },
    computed: {
        machine: function () {
            return this.machines.find(v => v.name === this.fresh.machine) || null;
        },
        tiles: function () {
            return this.machines.map(v => Object.assign({}, v.tile, {why: v.why, away: (v.why !== '')}, (v.why === '') ? {} : {lines: [v.why], meter: null}));
        },
        owner: function () {
            return ((this.machine === null) || (this.machine.user === undefined)) ? 'its user' : this.machine.user;
        },
        // Which machine, when there is more than one; its name; its size and key; then Check
        steps: function () {
            const where = {key: 'where', name: 'Where it is kept', question: 'Which machine keeps it?', says: 'A file on that machine\'s disk, encrypted: a stolen disk shows random bytes.', answer: this.fresh.machine};
            const rest = [
                {key: 'name', name: 'Name', question: 'What is it called, and where does it open?', says: '', answer: this.fresh.name},
                {key: 'key', name: 'Size and passphrase', question: 'How big is it, and what opens it?', says: '', answer: this.fresh.size},
                {key: 'check', name: 'Check', question: 'Check, then make it', says: '', answer: ''},
            ];
            return (this.machines.length > 1) ? [where].concat(rest) : rest;
        },
        // What the open step wants before Next; on one page, all of them
        step_ok: function () {
            const key = this.steps[Math.min(this.step, this.steps.length - 1)].key;
            const why = this.waits.find(v => ((this.mode === 'page') || (key === 'check') || (v.key === key)));
            return (why === undefined) ? {ok: true, why: ''} : {ok: false, why: why.text};
        },
        // What is still missing or wrong, by its step, in their order
        waits: function () {
            const fresh = this.fresh;
            const out = [];
            if (fresh.machine === '') {
                out.push({key: 'where', text: 'No machine can have volumes now; each says why'});
            }
            if (RE_NAME.test(fresh.name) === false) {
                out.push({key: 'name', text: 'A name of small letters, digits and hyphens first'});
            }
            if (fresh.target === '') {
                out.push({key: 'name', text: 'The folder it opens at first'});
            }
            if (this.key_safe === false) {
                out.push({key: 'key', text: KEY_SAID});
            }
            if (fresh.size === '') {
                out.push({key: 'key', text: 'Its size first'});
            }
            if (fresh.passphrase.length < PASSPHRASE_MIN) {
                out.push({key: 'key', text: `A passphrase of at least ${PASSPHRASE_MIN} characters first`});
            }
            if (fresh.again !== fresh.passphrase) {
                out.push({key: 'key', text: 'The same passphrase twice first'});
            }
            return out;
        },
        // What it comes to, a line a step
        lines: function () {
            const fresh = this.fresh;
            const out = [];
            if (this.machines.length > 1) {
                out.push({key: 'where', icon: ICONS.where, text: fresh.machine || 'No machine yet', note: 'its file is on that machine\'s disk'});
            }
            out.push({key: 'name', icon: ICONS.name, text: fresh.name || 'No name yet', note: `opens at ${fresh.target || '…'}`});
            out.push({key: 'key', icon: ICONS.key, text: `${fresh.size || 'No size yet'}, opened by its passphrase`, note: 'typed at every Open, and kept nowhere'});
            return out;
        },
    },
    watch: {
        'fresh.name': function () {
            this.refresh_target();
        },
        'fresh.machine': function () {
            this.refresh_target();
        },
    },
    methods: {
        step_go: function (index) {
            if ((index > this.step) && (this.step_ok.ok === false)) {
                return;
            }
            this.step = index;
        },
        refresh_target: function () {
            if (this.target_typed === false) {
                this.fresh.target = (this.fresh.name === '') ? '' : this.target_of(this.fresh.name);
            }
        },
        target_of: function (name) {
            const user = ((this.machine === null) || (this.machine.user === undefined)) ? 'you' : this.machine.user;
            return (user === 'root') ? `/root/${name}` : `/home/${user}/${name}`;
        },
        make: function () {
            if (this.waits.length > 0) {
                this.note = this.waits[0].text;
                return;
            }
            this.$emit('make', {machine: this.fresh.machine, name: this.fresh.name, target: this.fresh.target, size: this.fresh.size, passphrase: this.fresh.passphrase});
        },
    },
};

const KEY_SAID = 'A passphrase travels only over https or from a page on this machine: open this page over https to make one';
// The insides of 24x24 stroked svgs
const ICONS = {
    where: '<rect x="3" y="4" width="18" height="7" rx="1.5"/><rect x="3" y="13" width="18" height="7" rx="1.5"/><path d="M7 7.5h.01M7 16.5h.01"/>',
    name: '<path d="M3 6.5A1.5 1.5 0 0 1 4.5 5H9l2 2h8.5A1.5 1.5 0 0 1 21 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5z"/>',
    key: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
};

export default volume_form;
