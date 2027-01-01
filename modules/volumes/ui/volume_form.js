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
<step-frame title="New volume" :steps="steps" :step="step" :mode="mode" :can_next="step_ok.ok" :next_title="step_ok.why" create_label="Create" @step="step_go" @mode="mode = $event" @typed="note = ''" @cancel="$emit('cancel')" @create="make">
    <template #where>
        <div class="machine-cards" role="radiogroup" aria-label="Machine">
            <machine-tile v-for="item of tiles" :key="item.value" :item="item" :on="(item.value === fresh.machine)" :disabled="item.away" :title="item.why" @click="fresh.machine = item.value"/>
        </div>
    </template>
    <template #name>
        <div class="sf-fields">
            <div class="sf-field">
                <label for="vol-new-name">Name</label>
                <input id="vol-new-name" v-model.trim="fresh.name" class="sf-mono" placeholder="notes" maxlength="40" spellcheck="false" autocomplete="off">
                <p class="sf-hint">a-z 0-9 -</p>
                <p class="sf-hint">File: <code>/var/lib/serviceman/volumes/{{ fresh.name || 'notes' }}.img</code></p>
            </div>
            <div class="sf-field">
                <label for="vol-new-target">Folder</label>
                <input id="vol-new-target" v-model.trim="fresh.target" class="sf-mono" :placeholder="target_of('notes')" spellcheck="false" autocomplete="off" @input="target_typed = true">
                <p class="sf-hint">Existing files are copied in, the original stays unencrypted</p>
            </div>
        </div>
    </template>
    <template #key>
        <div class="sf-fields">
            <div class="sf-field">
                <label for="vol-new-size">Size</label>
                <input id="vol-new-size" v-model.trim="fresh.size" class="sf-mono" placeholder="10G" spellcheck="false" autocomplete="off">
                <p class="sf-hint">Min 64M</p>
            </div>
            <div class="sf-field">
                <label for="vol-new-passphrase">Passphrase</label>
                <input id="vol-new-passphrase" v-model="fresh.passphrase" type="password" autocomplete="new-password">
                <p class="sf-hint">Min {{ PASSPHRASE_MIN }} characters</p>
                <p class="sf-hint warn">Not stored. Lost passphrase: lost data</p>
            </div>
            <div class="sf-field">
                <label for="vol-new-again">Repeat passphrase</label>
                <input id="vol-new-again" v-model="fresh.again" type="password" autocomplete="new-password">
                <p v-if="((fresh.again !== '') && (fresh.again !== fresh.passphrase))" class="sf-hint bad">Passphrases differ</p>
            </div>
            <p v-if="(key_safe === false)" class="alert">{{ KEY_SAID }}</p>
        </div>
    </template>
    <template #check>
        <div class="check-rows">
            <div v-for="row of check_rows" :key="row.key" class="check-row">
                <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" v-html="row.icon"/>
                <span class="cr-text"><span>{{ row.title }}</span><span class="muted">{{ row.text }}</span></span>
                <button type="button" class="link" @click="step = steps.findIndex(v => (v.key === row.key))">Change</button>
            </div>
        </div>
    </template>
    <template #summary>
        <p v-for="row of sum_rows" :key="row.name" class="sum-line"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" v-html="row.icon"/><span class="sum-name">{{ row.name }}</span><span :class="{mono: row.mono}">{{ row.value }}</span></p>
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
        // Which machine, when there is more than one; its name; its size and key; then Review
        steps: function () {
            const where = {key: 'where', name: 'Machine', answer: this.fresh.machine};
            const rest = [
                {key: 'name', name: 'Name', answer: this.fresh.name},
                {key: 'key', name: 'Size and passphrase', answer: this.fresh.size},
                {key: 'check', name: 'Review', answer: ''},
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
                out.push({key: 'where', text: 'No machine available'});
            }
            if (RE_NAME.test(fresh.name) === false) {
                out.push({key: 'name', text: 'Name required: a-z 0-9 -'});
            }
            if (fresh.target === '') {
                out.push({key: 'name', text: 'Folder required'});
            }
            if (this.key_safe === false) {
                out.push({key: 'key', text: KEY_SAID});
            }
            if (fresh.size === '') {
                out.push({key: 'key', text: 'Size required'});
            }
            if (fresh.passphrase.length < PASSPHRASE_MIN) {
                out.push({key: 'key', text: `Passphrase required, min ${PASSPHRASE_MIN} characters`});
            }
            if (fresh.again !== fresh.passphrase) {
                out.push({key: 'key', text: 'Passphrases differ'});
            }
            return out;
        },
        // What it comes to, a row a step
        check_rows: function () {
            const fresh = this.fresh;
            const rows = [
                {key: 'name', icon: ICONS.name, title: 'Name', text: `${fresh.name || 'no name'}, ${fresh.target || 'none'}`},
                {key: 'key', icon: ICONS.key, title: 'Size', text: fresh.size || 'none'},
            ];
            return (this.machines.length > 1) ? [{key: 'where', icon: ICONS.where, title: 'Machine', text: fresh.machine || 'none'}].concat(rows) : rows;
        },
        // The same on one page, a value a line: [{name, icon, value, mono}]
        sum_rows: function () {
            const fresh = this.fresh;
            const rows = [
                {name: 'Name', icon: ICONS.label, value: fresh.name || 'no name', mono: (fresh.name !== '')},
                {name: 'Folder', icon: ICONS.name, value: fresh.target || 'none', mono: (fresh.target !== '')},
                {name: 'Size', icon: ICONS.key, value: fresh.size || 'none', mono: false},
            ];
            return (this.machines.length > 1) ? [{name: 'Machine', icon: ICONS.where, value: fresh.machine || 'none', mono: false}].concat(rows) : rows;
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

const KEY_SAID = 'HTTPS or localhost required';
// The insides of 24x24 stroked svgs
const ICONS = {
    label: '<path d="M3 12V4h8l10 10-8 8z"/><circle cx="7.5" cy="8.5" r="1.5"/>',
    where: '<rect x="3" y="4" width="18" height="7" rx="1.5"/><rect x="3" y="13" width="18" height="7" rx="1.5"/><path d="M7 7.5h.01M7 16.5h.01"/>',
    name: '<path d="M3 6.5A1.5 1.5 0 0 1 4.5 5H9l2 2h8.5A1.5 1.5 0 0 1 21 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5z"/>',
    key: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
};

export default volume_form;
