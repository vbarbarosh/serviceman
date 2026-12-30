import plural from './plural.js';
import secret_name_said from './secret_name_said.js';
import secret_write from './secret_write.js';
import service_kind from './service_kind.js';
import state_read from './state_read.js';
import step_frame from './step_frame.js';

// A new secret of the library, step by step: its name and value, then the programs given a
// copy of it.
//
// Emits: made({kept, said}), once it is there: what the door keeps now, and what was done in
// words; cancel
const secret_form = {
    template: `
<step-frame says="A value written down once, kept by serviceman and given to the programs that need it." :steps="steps" :step="step" :mode="mode" :can_next="value_ok.ok" :next_title="value_ok.why" :busy="busy" create_label="Create secret" @step="step_go" @mode="mode = $event" @typed="note = ''" @cancel="$emit('cancel')" @create="save">
    <template #value>
        <div class="sf-field">
            <label for="secret-name">Name</label>
            <input id="secret-name" ref="name" v-model.trim="name" class="sf-mono" placeholder="google-oauth" :class="{wrong: (name_said !== '')}" spellcheck="false">
            <p v-if="(name_said !== '')" class="sf-hint bad">{{ name_said }}</p>
            <p v-else class="sf-hint">a program asks for it by name: <code>secrets {{ name || 'google-oauth' }}</code></p>
        </div>
        <div class="sf-field">
            <span class="sf-label-row">
                <label for="secret-value">Value</label>
                <span class="row-of">
                    <button type="button" class="link" @click="shown = (shown === false)">{{ shown ? 'Hide' : 'Show' }}</button>
                    <button type="button" class="link" @click="$refs.file.click()">From a file…</button>
                    <input ref="file" type="file" hidden @change="value_from_file">
                </span>
            </span>
            <textarea id="secret-value" v-model="value" rows="4" class="sf-mono" :class="{'secret-hidden': (shown === false)}" placeholder='{"web": {"client_id": "…", "client_secret": "…"}}' spellcheck="false" autocomplete="off"></textarea>
        </div>
    </template>
    <template #given>
        <div v-if="((programs !== null) && (programs.length > 0))" class="sf-list" role="group" aria-label="The programs given a copy">
            <label v-for="item of programs" :key="item.name" class="sf-li" :class="{on: given.includes(item.name)}">
                <input v-model="given" type="checkbox" :value="item.name" :aria-label="('Given to ' + item.name)">
                <b>{{ item.name }}</b>
                <span class="muted">{{ item.what }}</span>
            </label>
        </div>
        <p v-if="(programs === null)" class="sf-hint"><span class="spin"/>reading the services…</p>
        <p v-else class="sf-hint">{{ (programs.length === 0) ? 'No program yet: it waits in the library. ' : '' }}An image reads no secret: give it a variable, on its own page.</p>
    </template>
    <template #summary>
        <p class="sum-line"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="8" cy="15" r="4"/><path d="M11 12l9-9M17 6l3 3M15 8l2 2"/></svg><span class="mono">{{ name || 'no name yet' }}</span></p>
        <p class="sum-line"><span>{{ (value === '') ? 'no value yet' : plural(value.length, '# character, in the library', '# characters, in the library') }}</span></p>
        <p class="sum-line"><span>{{ (given.length === 0) ? 'given to no service yet' : ('a copy for ' + given.join(', ')) }}</span></p>
    </template>
    <template #note>
        <span class="bad">{{ note }}</span>
    </template>
</step-frame>
`,
    components: {'step-frame': step_frame},
    emits: ['cancel', 'made'],
    data: function () {
        // shown: the value as it is, not in dots
        // given: the programs given a copy; programs: those there are, null while read
        return {name: '', value: '', shown: false, given: [], programs: null, step: 0, mode: 'steps', note: '', busy: false};
    },
    computed: {
        // What the door would say to the name as it stands, said under its box before it is asked
        name_said: function () {
            return secret_name_said(this.name);
        },
        steps: function () {
            return [
                {key: 'value', name: 'Value', question: 'What is the secret?', says: 'Kept by serviceman only, never in the config.', answer: this.name},
                {key: 'given', name: 'Given to', question: 'Which programs get it?', says: 'Each gets a copy of its own, under the same name; none is fine, it waits in the library.', answer: (this.given.length === 0) ? 'the library alone' : this.given.join(', ')},
            ];
        },
        value_ok: function () {
            if (this.name === '') {
                return {ok: false, why: 'A name first'};
            }
            if (this.name_said !== '') {
                return {ok: false, why: this.name_said};
            }
            return (this.value === '') ? {ok: false, why: 'Its value first'} : {ok: true, why: ''};
        },
    },
    methods: {
        plural,
        // The services started with the command that reads one (secrets_deliver)
        programs_read: async function () {
            try {
                const state = await state_read();
                this.programs = state.services.filter(v => (v.type === 'shell')).map(v => ({name: v.name, what: [service_kind(v).word, ((v.remotes === undefined) || (v.remotes.length === 0)) ? '' : v.remotes[0]].filter(vv => vv !== '').join(' · ')}));
            }
            catch {
                this.programs = [];
            }
        },
        step_go: function (index) {
            if ((index > this.step) && (this.value_ok.ok === false)) {
                return;
            }
            this.step = index;
        },
        value_from_file: async function (event) {
            const file = event.target.files[0];
            if (file !== undefined) {
                this.value = await file.text();
            }
            event.target.value = '';
        },
        // The library first, then a copy for each service ticked, each from the library by name.
        // What the door did not take stays as it was typed, to be put right
        save: async function () {
            if (this.value_ok.ok === false) {
                this.note = this.value_ok.why;
                return;
            }
            const name = this.name;
            this.busy = true;
            this.note = '';
            let kept = await secret_write({name, value: this.value});
            for (const service of this.given) {
                if (kept.error !== undefined) {
                    break;
                }
                kept = await secret_write({service, name, copy_from: name});
            }
            this.busy = false;
            if (kept.error !== undefined) {
                this.note = kept.error;
                this.step = 0;
                return;
            }
            this.$emit('made', {kept, said: (this.given.length === 0) ? `${name} is kept` : `${name} is kept, and given to ${this.given.join(', ')}`});
        },
    },
    created: function () {
        this.programs_read();
    },
    mounted: function () {
        this.$refs.name.focus({preventScroll: true});
    },
};

export default secret_form;
