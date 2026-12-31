import app_host_of from './app_host_of.js';
import app_name_field from './app_name_field.js';
import app_name_free from './app_name_free.js';
import app_name_of from './app_name_of.js';
import app_name_wrong from './app_name_wrong.js';
import control_call from './control_call.js';
import github_address_parse from './github_address_parse.js';
import github_token_hint from './github_token_hint.js';
import step_frame from './step_frame.js';

// A new app from a repository on GitHub, in two steps: the repository's address, pasted as the
// browser shows it, with a token where it is private, and the app's name, taken from the address
// until another is typed. serviceman fetches the repository and serves its pages as they are.
//
//     names     the names every service has
//     suffix    what an app's address has after its name: localhost
//
// Emits: made(said), what was answered; cancel
const app_github_add = {
    template: `
<step-frame title="An app from GitHub" :steps="steps" :step="step" :mode="mode" :can_next="step_ok.ok" :next_title="step_ok.why" :busy="busy" create_label="Make the app" busy_label="Taking it from GitHub…" @step="step_go" @mode="mode = $event" @typed="note = ''" @cancel="$emit('cancel')" @create="make">
    <template #repository>
        <div class="sf-field">
            <label for="app-new-github">Its address</label>
            <input id="app-new-github" ref="address" v-model.trim="address" class="sf-mono" :class="{wrong: is_address_wrong}" inputmode="url" placeholder="https://github.com/you/games" spellcheck="false" autocomplete="off" autocapitalize="none" aria-describedby="app-new-github-hint" :aria-invalid="is_address_wrong" @keydown.enter="go_on">
            <p id="app-new-github-hint" class="sf-hint" :class="{bad: is_address_wrong}">{{ is_address_wrong ? address_wrong : 'as the browser shows it; the address of a folder in it takes that folder alone' }}</p>
        </div>
        <div class="sf-field">
            <label for="app-new-github-token">Token</label>
            <input id="app-new-github-token" v-model.trim="token" class="sf-mono secret" placeholder="github_pat_…" spellcheck="false" autocomplete="off" autocapitalize="none" aria-describedby="app-new-github-token-hint" @keydown.enter="go_on">
            <github-token-hint id="app-new-github-token-hint" class="sf-hint" :given="given"/>
        </div>
    </template>
    <template #name>
        <app-name-field :model-value="name" :wrong="name_wrong" :suffix="suffix" placeholder="games" @update:model-value="name_typed = $event" @enter="go_on"/>
    </template>
    <template #summary>
        <p v-for="line of lines" :key="line.key" class="sum-line"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true" v-html="line.icon"/><span>{{ line.text }}<template v-if="(line.note !== '')">, {{ line.note }}</template></span></p>
    </template>
    <template #note>
        <span class="bad">{{ note }}</span>
    </template>
</step-frame>
`,
    components: {'app-name-field': app_name_field, 'github-token-hint': github_token_hint, 'step-frame': step_frame},
    props: {
        names: {type: Array, required: true},
        suffix: {type: String, required: true},
    },
    emits: ['cancel', 'made'],
    data: function () {
        // name_typed: null while the name is the address's own
        return {address: '', token: '', name_typed: null, step: 0, mode: 'steps', busy: false, note: ''};
    },
    computed: {
        steps: function () {
            return [
                {key: 'repository', name: 'Repository', question: 'Which repository on GitHub?', says: 'Its pages ready to open: they are served as they are, nothing is built.', answer: this.repository},
                {key: 'name', name: 'Name', question: 'What is it called?', says: 'Its address is named after it.', answer: this.name},
            ];
        },
        // What the address names (github_address_parse), or null
        given: function () {
            return github_address_parse(this.address);
        },
        repository: function () {
            return (this.given === null) ? '' : `${this.given.owner}/${this.given.repo}`;
        },
        // The last folder of the address, or the repository
        name: function () {
            if (this.name_typed !== null) {
                return this.name_typed;
            }
            if (this.given === null) {
                return '';
            }
            const folders = this.given.words.slice(1);
            return app_name_free(app_name_of((folders.length === 0) ? this.given.repo : folders[folders.length - 1]), this.names);
        },
        address_wrong: function () {
            if (this.address === '') {
                return 'A repository first';
            }
            return (this.given === null) ? 'An address on GitHub, like https://github.com/you/games' : '';
        },
        // Said in red once something is typed; an empty one is said beside Next
        is_address_wrong: function () {
            return (this.address !== '') && (this.address_wrong !== '');
        },
        // On its way its name is its own, though serviceman may list it before it answers
        name_wrong: function () {
            return this.busy ? '' : app_name_wrong(this.name, this.names);
        },
        // What is still missing or wrong, by its step, in their order
        waits: function () {
            return [{key: 'repository', text: this.address_wrong}, {key: 'name', text: this.name_wrong}].filter(v => (v.text !== ''));
        },
        // What the open step wants before Next; on one page, both of them
        step_ok: function () {
            const wait = this.waits.find(v => ((this.mode === 'page') || (v.key === this.steps[this.step].key)));
            return (wait === undefined) ? {ok: true, why: ''} : {ok: false, why: wait.text};
        },
        // What it comes to, a line a step
        lines: function () {
            const words = (this.given === null) ? [] : this.given.words;
            return [
                {key: 'repository', icon: ICONS.repository, text: this.repository || 'No repository yet', note: words.join('/')},
                {key: 'name', icon: ICONS.name, text: this.name || 'No name yet', note: (this.name === '') ? '' : `opens at ${app_host_of(this.name, this.suffix)}`},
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
        // Enter in a field: on to the name, or Make where that is the last thing asked
        go_on: function () {
            if ((this.mode === 'steps') && (this.step < (this.steps.length - 1))) {
                this.step_go(this.step + 1);
                return;
            }
            this.make();
        },
        make: async function () {
            if (this.busy) {
                return;
            }
            if (this.waits.length > 0) {
                this.note = this.waits[0].text;
                return;
            }
            const typed = this.name_typed;
            const body = Object.assign({address: this.given.address}, (this.token === '') ? {} : {token: this.token});

            // On its way it keeps the name it was sent with, though serviceman may list it, and the
            // address would then give the next one free
            this.name_typed = this.name;
            this.busy = true;
            this.note = '';
            try {
                this.$emit('made', await control_call(`/api/v1/apps/${encodeURIComponent(this.name)}/github`, 'PUT', body));
            }
            catch (error) {
                this.note = error.message;
                this.name_typed = typed;
                this.busy = false;
            }
        },
    },
    mounted: function () {
        this.$refs.address.focus({preventScroll: true});
    },
};

// The insides of 24x24 stroked svgs
const ICONS = {
    repository: '<circle cx="6" cy="6" r="2.5"/><circle cx="6" cy="18" r="2.5"/><circle cx="18" cy="8" r="2.5"/><path d="M6 8.5v7M18 10.5c0 4-6 3-11 6"/>',
    name: '<path d="M3 12V4h8l10 10-8 8z"/><circle cx="7.5" cy="8.5" r="1.5"/>',
};

export default app_github_add;
