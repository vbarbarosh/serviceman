import control_call from './control_call.js';
import snippet from './snippet.js';
import step_frame from './step_frame.js';
import token_level_of from './token_level_of.js';
import token_lines from './token_lines.js';
import token_machines_said from './token_machines_said.js';
import token_rights from './token_rights.js';
import token_section_said from './token_section_said.js';
import token_section_set from './token_section_set.js';
import token_sections from './token_sections.js';
import token_sections_said from './token_sections_said.js';
import token_words from './token_words.js';

// Names in a sentence: "shop, wiki and blog"
const NAMES = new Intl.ListFormat('en-GB', {type: 'conjunction'});

// How the rights are given, for who sees them the first time: what a level gives is read once it is pressed
const RIGHTS_SAYS = 'Press a level in a section to read what it may then do. It never touches the secrets, the config or another token.';

// A new token's answers before any is given
const TOKEN_NEW = {label: '', remotes: [], rights: [], folders: [], fence_with: [], services: [], apps_own: true};

// How long the machines are not asked whether they can make a fence, for the next letter of a folder
const FENCE_WAIT_MS = 500;

// What a token is for, may do and where: a new one's, step by step, or one there is, on its own
// page, changed in place, the token staying the same.
//
//     token       the token changed, as GET /api/v1/tokens gives it; null for a new one
//     remotes     the names of the machines there are
//     services    the app folders a versions right can be kept to
//     services_on the machine each of them is on, by its name
//
// Emits: made(answer), saved(answer): what the door answered; cancel
const token_form = {
    template: `
<step-frame :says="((token === null) ? 'A key for an agent, a script or a person, with the rights you give it.' : ('What ' + token.label + ' may do, and on which machines. The token stays the same: whoever holds it goes on.'))" :steps="steps" :step="step" :mode="mode_shown" :switchable="(token === null)" :can_next="step_ok.ok" :next_title="step_ok.why" :busy="busy" :create_label="((token === null) ? 'Make the token' : 'Save the changes')" @step="step_go" @mode="mode = $event" @typed="note = ''" @cancel="$emit('cancel')" @create="create_click">
    <template #who>
        <div class="sf-field">
            <label for="tk-label">Label</label>
            <input id="tk-label" ref="label" v-model.trim="label" placeholder="the agent of the notes project" spellcheck="false">
            <p v-if="(token === null)" class="sf-hint">it names the token here and in the log</p>
        </div>
    </template>
    <template #rights>
        <p v-if="((mode_shown === 'page') && (token === null))" class="sf-hint">{{ RIGHTS_SAYS }}</p>
        <div class="tk-row">
            <button type="button" @click="click_all_read_only">All: read only</button>
            <span class="muted">every section to Read, Terminals to None</span>
        </div>
        <div class="sf-list sf-rights">
            <template v-for="section of sections" :key="section.value">
                <div class="sf-li">
                    <b>{{ section.label }}</b>
                    <span class="seg" role="group" :aria-label="('What it may do with ' + section.label)">
                        <button v-for="level of section.levels" :key="level.value" type="button" :class="{on: (level.value === level_of(section))}" :aria-pressed="(level.value === level_of(section))" :title="level_said(section, level)" @click="click_level(section, level)">{{ level.label }}</button>
                    </span>
                    <span class="muted"><token-words :parts="token_section_said(section, form_item)"/></span>
                </div>
                <div v-if="(section.value === folders_under)" class="sf-li tk-under sf-field">
                    <label for="tk-folders">Folders</label>
                    <textarea id="tk-folders" v-model="folders" :rows="Math.min(6, Math.max(2, folders_list.length + 1))" class="sf-mono" placeholder="~/visual-agency&#10;~/notes" spellcheck="false"></textarea>
                    <p v-if="(section.value === 'files')" class="sf-hint">One a line, the same on each machine; <code>~</code> is its home. One not there yet is made at the first write; a link that leads out of it is refused.</p>
                    <p v-else class="sf-hint">One a line, the same on each machine, and there already; <code>~</code> is its home.</p>
                </div>
                <div v-if="((section.value === 'terminals') && fenced)" class="sf-li tk-under sf-field">
                    <label for="tk-internet">With</label>
                    <div class="tk-with">
                        <div class="check"><input id="tk-internet" v-model="fence_with" type="checkbox" value="internet"> <label for="tk-internet">the internet, but no machine near it</label></div>
                        <div class="check"><input id="tk-ai-box" v-model="fence_with" type="checkbox" value="ai-box"> <label for="tk-ai-box"><code>~/ai-box/bin/run</code>, its boxes on these folders alone</label></div>
                    </div>
                    <p class="sf-hint">{{ (folders_under === 'files') ? 'The folders are the ones named under Files. ' : '' }}Its home is empty at every start, and sudo and docker do not work in there: an agent that needs them wants Write.{{ fence_with.includes('ai-box') ? ' Its boxes have a Claude sign-in of their own: sign in once, in the first of them.' : '' }}</p>
                </div>
            </template>
        </div>
        <token-rights v-if="(mode_shown === 'steps')" v-model:rights="rights_chosen" v-model:apps_own="apps_own" v-model:services_every="services_every" v-model:services_chosen="services_chosen" v-model:open="rights_open" :services="services"/>
    </template>
    <template #where>
        <div class="sf-list tk-machines" role="group" aria-label="The machines it reaches">
            <label class="sf-li" :class="{on: every}"><input v-model="every" type="checkbox"><b>every machine</b><span class="muted">new ones too</span></label>
            <label v-for="name of remotes" :key="name" class="sf-li" :class="{on: (every === false) && remotes_chosen.includes(name), off: every}"><input v-model="remotes_chosen" type="checkbox" :value="name" :disabled="every"><b>{{ name }}</b></label>
        </div>
        <p v-if="(remotes.length === 0)" class="sf-hint">no machine yet</p>
        <p v-if="fence_asking" class="sf-hint">Asking the machines whether they can fence a terminal…</p>
        <template v-for="row of fence_rows" :key="row.names">
            <p class="sf-hint" :class="((row.said === null) ? 'ok' : 'warn')">{{ row.names }}: {{ (row.said === null) ? 'ready to fence its terminals' : row.said }}{{ (row.command === null) ? '' : '. Run there once:' }}</p>
            <snippet v-if="(row.command !== null)" :text="row.command" prompt/>
        </template>
        <p v-if="fence_rows.some(v => (v.said !== null))" class="sf-hint"><button type="button" class="link" @click="fence_ask">Ask again</button></p>
        <p v-for="text of machines_missing" :key="text" class="sf-hint warn">{{ text }}</p>
        <token-rights v-if="(mode_shown === 'page')" v-model:rights="rights_chosen" v-model:apps_own="apps_own" v-model:services_every="services_every" v-model:services_chosen="services_chosen" v-model:open="rights_open" :services="services"/>
    </template>
    <template #check>
        <div class="check-rows">
            <div v-for="row of check_rows" :key="row.key" class="check-row">
                <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true" v-html="row.icon"/>
                <span class="cr-text"><span>{{ row.title }}</span><token-lines v-if="(row.key === 'rights')" :token="form_item"/><span v-else class="muted">{{ row.text }}</span></span>
                <button type="button" class="link" @click="step = row.step">Change</button>
            </div>
        </div>
    </template>
    <template #summary>
        <p v-for="row of check_rows" :key="row.key" class="sum-line"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true" v-html="row.icon"/><token-lines v-if="((row.key === 'rights') && (row.text !== ''))" :token="form_item"/><span v-else>{{ row.text || 'nothing yet' }}</span></p>
    </template>
    <template #note>
        <span v-if="((step_ok.ok === false) && (note === '') && (mode_shown === 'page'))" class="muted">{{ not_ready_said }}</span>
        <span :class="(bad ? 'bad' : 'muted')">{{ note }}</span>
    </template>
</step-frame>
`,
    components: {snippet, 'step-frame': step_frame, 'token-lines': token_lines, 'token-rights': token_rights, 'token-words': token_words},
    props: {
        token: {type: Object, default: null},
        remotes: {type: Array, required: true},
        services: {type: Array, required: true},
        services_on: {type: Object, required: true},
    },
    emits: ['cancel', 'made', 'saved'],
    data: function () {
        const token = (this.token === null) ? TOKEN_NEW : this.token;
        return {
            RIGHTS_SAYS,
            // The sections a token's rights are given by (token_sections)
            sections: token_sections,
            // The step a new one is at and how its form is shown
            step: 0,
            mode: 'steps',
            label: token.label,
            every: token.remotes.includes('*'),
            remotes_chosen: token.remotes.filter(v => (v !== '*')),
            rights_chosen: token.rights.slice(),
            folders: token.folders.join('\n'),
            // What its fence has besides the folders, and whether each machine can make it, as it
            // said when it was asked last; `fence_asking` while they are asked
            fence_with: token.fence_with.slice(),
            fence_answers: {},
            fence_asking: false,
            // Its versions right is of the app folders ticked, or of every one, a tick of its own:
            // kept to none, as serviceman has it, is every one. One that is gone is ticked no more.
            services_every: token.rights.includes('versions') && (token.services.length === 0),
            services_chosen: token.services.filter(v => this.services.includes(v)),
            // Its apps right kept to the apps it makes: one given the right now starts kept
            apps_own: (token.rights.includes('apps') || token.rights.includes('app_folders')) ? token.apps_own : true,
            // The rights one by one are closed, but for a token whose app folders are gone: what it wants is there
            rights_open: token.rights.includes('versions') && (token.services.length > 0) && (token.services.some(v => this.services.includes(v)) === false),
            busy: false,
            bad: false,
            note: '',
        };
    },
    computed: {
        folders_list: function () {
            return this.folders.split('\n').map(v => v.trim()).filter(v => (v !== ''));
        },
        // New versions with no app folder ticked yet, nor every one: of none
        versions_of_none: function () {
            return this.rights_chosen.includes('versions') && (this.services_every === false) && (this.services_chosen.length === 0);
        },
        // Each machine not ticked that app folders ticked are on: a new version goes there
        machines_missing: function () {
            if (this.every || this.services_every || (this.rights_chosen.includes('versions') === false)) {
                return [];
            }
            const missing = this.remotes.filter(v => (this.remotes_chosen.includes(v) === false));
            const out = [];
            for (const remote of missing) {
                const names = this.services_chosen.filter(v => (this.services_on[v] === remote));
                if (names.length > 0) {
                    out.push(`${remote} is not ticked: new versions of ${NAMES.format(names)}, which ${(names.length === 1) ? 'is' : 'are'} on it, would be refused.`);
                }
            }
            return out;
        },
        // A right of the file manager, which is kept within the folders typed
        files_chosen: function () {
            return this.rights_chosen.includes('files') || this.rights_chosen.includes('files_read');
        },
        // Terminals kept within the same folders, by a fence of its machine's
        fenced: function () {
            return this.rights_chosen.includes('terminals_fenced') && (this.rights_chosen.includes('terminals') === false);
        },
        // The section the folders are typed under: the files, or the terminals where it has no files
        folders_under: function () {
            if (this.files_chosen) {
                return 'files';
            }
            return this.fenced ? 'terminals' : '';
        },
        // What its machines are asked of its fence, '' while there is nothing to ask
        fence_query: function () {
            const remotes = this.every ? this.remotes : this.remotes_chosen;
            if ((this.fenced === false) || (this.folders_list.length === 0) || (remotes.length === 0)) {
                return '';
            }
            const words = [].concat(remotes.map(v => ['remote', v]), this.folders_list.map(v => ['folder', v]), this.fence_with.map(v => ['with', v]));
            return new URLSearchParams(words).toString();
        },
        // What its machines answered, those that said the same in one row
        fence_rows: function () {
            const rows = new Map();
            for (const [name, {said, command}] of Object.entries(this.fence_answers)) {
                const key = JSON.stringify([said, command]);
                rows.set(key, {said, command, names: (rows.has(key) ? rows.get(key).names : []).concat(name)});
            }
            return Array.from(rows.values(), v => Object.assign(v, {names: NAMES.format(v.names)}));
        },
        // Who for, its rights, its machines, then Check; an edit is one page of the first three
        steps: function () {
            const out = [
                {key: 'who', name: 'Who for', question: 'Who is it for?', says: 'Who or what holds it: the agent of a project, a script, a person.', answer: this.label},
                {key: 'rights', name: 'Rights', question: 'What may it do?', says: RIGHTS_SAYS, answer: this.rights_text},
                {key: 'where', name: 'Where', question: 'On which machines?', says: 'What it may do, it may do on these.', answer: token_machines_said(this.form_item)},
            ];
            if ((this.token === null) && (this.mode === 'steps')) {
                out.push({key: 'check', name: 'Check', question: 'Check, then make it', says: 'Made, it is shown once to copy: only its hash is kept.', answer: ''});
            }
            return out;
        },
        // The form's answers as a token is said: for its own lines, and Check's
        form_item: function () {
            const rights = this.versions_of_none ? this.rights_chosen.filter(v => (v !== 'versions')) : this.rights_chosen;
            return {label: this.label, remotes: this.every ? ['*'] : this.remotes_chosen, rights, folders: this.folders_list, fence_with: this.fence_with, services: this.services_every ? [] : this.services_chosen, apps_own: this.apps_own, apps: (this.token === null) ? null : this.token.apps};
        },
        rights_text: function () {
            return token_sections_said(this.form_item).map(v => text_of(v.brief)).join(' · ');
        },
        check_rows: function () {
            const item = this.form_item;
            return [
                {key: 'who', step: 0, title: 'Who for', icon: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-8 8-8s8 3.6 8 8"/>', text: item.label},
                {key: 'rights', step: 1, title: 'Rights', icon: '<path d="M12 3l7 3v5c0 4.5-3 8.3-7 10-4-1.7-7-5.5-7-10V6z"/>', text: this.rights_text},
                {key: 'where', step: 2, title: 'Where', icon: '<rect x="3" y="4" width="18" height="7" rx="1.5"/><rect x="3" y="13" width="18" height="7" rx="1.5"/><path d="M7 7.5h.01M7 16.5h.01"/>', text: token_machines_said(item)},
            ];
        },
        // A token changed has every step on one page
        mode_shown: function () {
            return (this.token === null) ? this.mode : 'page';
        },
        // What the open step wants before Next
        step_ok: function () {
            const key = (this.mode_shown === 'page') ? 'all' : this.steps[Math.min(this.step, this.steps.length - 1)].key;
            if (((key === 'who') || (key === 'all')) && (this.label === '')) {
                return {ok: false, why: 'It wants a label first.'};
            }
            if (key === 'rights') {
                return {ok: (this.rights_wanting === ''), why: this.rights_wanting};
            }
            if (key === 'where') {
                return {ok: (this.where_wanting === ''), why: this.where_wanting};
            }
            if ((key === 'all') || (key === 'check')) {
                return {ok: this.ready, why: this.not_ready_said};
            }
            return {ok: true, why: ''};
        },
        ready: function () {
            return this.not_ready_said === '';
        },
        // What the form wants before the token can be made or saved, said beside the button
        not_ready_said: function () {
            return this.rights_wanting || this.where_wanting;
        },
        // What its machines want: an app it makes runs on one, and with none it could make none
        where_wanting: function () {
            if (this.rights_chosen.includes('app_folders') && (this.every === false) && (this.remotes_chosen.length === 0)) {
                return 'Its apps want a machine to run on: tick one, or every machine.';
            }
            return '';
        },
        // What its label and its rights want
        rights_wanting: function () {
            if (this.label === '') {
                return 'It wants a label first.';
            }
            if (this.rights_chosen.length === 0) {
                return 'It may do nothing yet: press a level in a section.';
            }
            if (this.files_chosen && (this.folders_list.length === 0)) {
                return 'Its files want a folder: one a line, under Files.';
            }
            if (this.fenced && (this.folders_list.length === 0)) {
                return 'Its terminals want a folder: one a line, under Terminals.';
            }
            if (this.fenced && this.folders_list.some(v => /^(?:~|\/|\/home|\/root)\/*$/.test(v))) {
                return 'A fence around a whole home keeps nothing apart: name folders in it.';
            }
            if (this.versions_of_none) {
                return 'Its new versions want an app folder: tick one under the rights one by one, or every one.';
            }
            return '';
        },
    },
    watch: {
        fence_query: {
            immediate: true,
            handler: function (query) {
                clearTimeout(this.fence_timer);
                this.fence_answers = {};
                this.fence_asking = (query !== '');
                if (this.fence_asking) {
                    this.fence_timer = setTimeout(this.fence_ask, FENCE_WAIT_MS);
                }
            },
        },
    },
    methods: {
        token_section_said,
        // Whether its machines can make the fence, said beside each: a token is made all the same,
        // and one that cannot says why again when a terminal is asked for
        fence_ask: async function () {
            const query = this.fence_query;
            let answers;
            this.fence_answers = {};
            this.fence_asking = true;
            try {
                answers = await control_call(`/api/v1/fence_check?${query}`, 'GET');
            }
            catch {
                answers = {};
            }

            // The last question's answer alone: another was asked meanwhile, or none is any more
            if (query === this.fence_query) {
                this.fence_answers = answers;
                this.fence_asking = false;
            }
        },
        level_of: function (section) {
            return token_level_of(section, this.form_item);
        },
        // The sentence of a level before it is pressed
        level_said: function (section, level) {
            return text_of(token_section_said(section, {rights: level.rights, folders: this.folders_list, fence_with: this.fence_with, services: [], apps_own: (level.apps_own === true), apps: null}));
        },
        // A level is the whole of its section: with it goes which app folders the new versions were of
        click_level: function (section, level) {
            this.rights_chosen = token_section_set(this.rights_chosen, section, level.value);
            if (section.value === 'apps') {
                this.apps_own = (level.apps_own !== false);
                this.services_every = level.rights.includes('versions');
                this.services_chosen = [];
            }
        },
        click_all_read_only: function () {
            for (const section of token_sections) {
                const read = section.levels.find(v => (v.value === 'read'));
                this.click_level(section, (read === undefined) ? section.levels[0] : read);
            }
        },
        step_go: function (index) {
            if ((index > this.step) && (this.step_ok.ok === false)) {
                return;
            }
            this.step = index;
        },
        // Make the token or save the changes; a step that wants something opens first
        create_click: async function () {
            if (this.ready === false) {
                if ((this.token === null) && (this.mode === 'steps')) {
                    this.step = (this.label === '') ? 0 : ((this.rights_wanting === '') ? 2 : 1);
                }
                return;
            }
            await this.save();
        },
        save: async function () {
            const {label, remotes, rights, folders, fence_with, services, apps_own} = this.form_item;
            const body = {label, remotes, rights, folders, fence_with, services, apps_own};
            this.busy = true;
            this.bad = false;
            this.note = '';
            try {
                if (this.token === null) {
                    this.$emit('made', await control_call('/api/v1/tokens', 'POST', body));
                    return;
                }
                this.$emit('saved', await control_call(`/api/v1/tokens/${this.token.id}`, 'PUT', body));
            }
            catch (error) {
                this.bad = true;
                this.note = error.message;
            }
            finally {
                this.busy = false;
            }
        },
    },
    mounted: function () {
        if (this.token === null) {
            this.$refs.label.focus();
        }
    },
    unmounted: function () {
        clearTimeout(this.fence_timer);
    },
};

function text_of(parts)
{
    return parts.map(v => (v.name === undefined) ? v : v.name).join('');
}

export default token_form;
