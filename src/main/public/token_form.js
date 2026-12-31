import changes_bar from './changes_bar.js';
import control_call from './control_call.js';
import seg_choice from './seg_choice.js';
import snippet from './snippet.js';
import step_frame from './step_frame.js';
import token_changes_said from './token_changes_said.js';
import token_folders_named from './token_folders_named.js';
import token_level_of from './token_level_of.js';
import token_level_ticked from './token_level_ticked.js';
import token_lines from './token_lines.js';
import token_machines_said from './token_machines_said.js';
import token_rights from './token_rights.js';
import token_section_brief from './token_section_brief.js';
import token_section_said from './token_section_said.js';
import token_section_set from './token_section_set.js';
import token_sections from './token_sections.js';
import token_sections_said from './token_sections_said.js';
import token_words from './token_words.js';
import tokens_aside_said from './tokens_aside_said.js';

// Names in a sentence: "shop, wiki and blog"
const NAMES = new Intl.ListFormat('en-GB', {type: 'conjunction'});

// How the rights are given, for who sees them the first time: what a level gives is read once it is pressed
const RIGHTS_SAYS = 'Press a level in a section to read what it may then do. It never touches the secrets, the config or another token.';

// A new token's answers before any is given
const TOKEN_NEW = {label: '', remotes: [], rights: [], folders: [], fence_with: [], services: [], apps_own: true};

// How long the machines are not asked whether they can make a fence, for the next letter of a folder
const FENCE_WAIT_MS = 500;

// How long Saved is said
const SAVED_MS = 3000;

// What a token is changed by, each as the form has it (fields_from_token)
const FIELDS = ['label', 'every', 'remotes_chosen', 'rights_chosen', 'folders', 'fence_with', 'services_every', 'services_chosen', 'apps_own'];

// A fence around one of these is around everything its user has
const RE_HOME = /^(?:~|\/|\/home|\/root)\/*$/;

const SHIELD_ICON = '<path d="M12 3l7 3v5c0 4.5-3 8.3-7 10-4-1.7-7-5.5-7-10V6z"/>';
const MACHINES_ICON = '<rect x="3" y="4" width="18" height="7" rx="1.5"/><rect x="3" y="13" width="18" height="7" rx="1.5"/><path d="M7 7.5h.01M7 16.5h.01"/>';

// A token there is, its page: what it may do and where stands in choices and fields, and is changed where it
// stands. Nothing of it is written before Save, in the bar that comes with the first change. What a level
// gives, and what a field is, it says under the mouse. One that is revoked is there to be read.
const CARDS = `
<div v-else class="tk-page" :style="{'--svc-bar': ((bar_height === 0) ? undefined : (bar_height + 'px'))}">
    <div class="svc-set">
    <fieldset class="svc-set-cards" :disabled="is_revoked" :title="(is_revoked ? (token.label + ' is revoked: there is nothing to change in it any more') : undefined)">
        <div class="svc-set-left">
            <section class="card svc-set-card">
                <div class="svc-set-head">
                    <b title="It never touches the secrets, the config or another token"><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">${SHIELD_ICON}</svg>Rights</b>
                    <span class="svc-set-acts"><button type="button" title="Every section to Read, Terminals to None" @click="click_all_read_only">All: read only</button></span>
                </div>
                <div class="svc-set-grid">
                    <template v-for="section of sections" :key="section.value">
                        <label>{{ section.label }}</label>
                        <div>
                            <div class="line">
                                <seg-choice :model-value="(level_ticked(section) || 'some')" :class="{changed: is_changed(section), wrong: ((wrongs.rights !== undefined) && (section === sections[0]))}" :options="level_options(section)" :label="('What it may do with ' + section.label)" @update:model-value="level_pick(section, $event)"/>
                                <span v-if="(level_ticked(section) === null)" class="muted tk-some">{{ some_said(section) }}</span>
                            </div>
                            <p v-if="((wrongs.rights !== undefined) && (section === sections[0]))" class="bad">{{ wrongs.rights }}</p>
                        </div>
                        <template v-if="((section.value === 'terminals') && fenced)">
                            <label class="tk-sub" title="Its home is empty at every start, and sudo and docker do not work in there: an agent that needs them wants Write">With</label>
                            <div class="tk-with">
                                <label class="check" title="But no machine near it"><input v-model="fence_with" type="checkbox" value="internet"> internet</label>
                                <label class="check" title="~/ai-box/bin/run, its boxes on these folders alone. They have a Claude sign-in of their own: sign in once, in the first of them"><input v-model="fence_with" type="checkbox" value="ai-box"> ai-box</label>
                            </div>
                        </template>
                        <!-- Its files and its fenced terminals have the same folders, which stand under both -->
                        <template v-if="((section.value === 'terminals') && (folders_under !== ''))">
                            <label :title="folders_title">Folders</label>
                            <div>
                                <div v-for="(folder, index) of folder_rows" :key="index" :data-row="index" class="line">
                                    <input :value="folder" :class="{changed: is_folder_new(folder), wrong: is_folder_wrong(folder)}" :placeholder="((folder_rows.length === 1) ? '~/notes' : undefined)" aria-label="A folder" spellcheck="false" autocomplete="off" autocapitalize="none" @input="folder_set(index, $event.target.value)">
                                    <button type="button" class="x" title="Take this folder away" aria-label="Take this folder away" @click="folder_drop(index)">×</button>
                                </div>
                                <p v-if="(wrongs.folders !== undefined)" class="bad">{{ wrongs.folders }}</p>
                                <button type="button" class="add" @click="click_folder"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>folder</button>
                            </div>
                        </template>
                        <template v-if="((section.value === 'apps') && (apps_made !== null))">
                            <label class="tk-sub" title="The apps it made: it updates and removes these alone">Its apps</label>
                            <div class="tk-made-apps">
                                <a v-for="name of apps_made" :key="name" :href="('/services/' + encodeURIComponent(name))">{{ name }}</a>
                                <span v-if="(apps_made.length === 0)" class="muted">none yet</span>
                            </div>
                        </template>
                    </template>
                </div>
                <token-rights v-model:rights="rights_chosen" v-model:apps_own="apps_own" v-model:services_every="services_every" v-model:services_chosen="services_chosen" v-model:open="rights_open" :services="services" :wanting="(wrongs.versions || '')"/>
            </section>
        </div>
        <div class="svc-set-right">
            <section class="card svc-set-card">
                <div class="svc-set-head">
                    <b title="What it may do, it may do on these"><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">${MACHINES_ICON}</svg>Where</b>
                    <span v-if="fence_asking" class="svc-set-acts muted" title="Asking the machines whether they can fence a terminal"><span class="spin"/>asking…</span>
                </div>
                <div class="svc-set-rows">
                    <div class="tk-machines" :class="{wrong: (wrongs.machines !== undefined)}" role="group" aria-label="The machines it reaches">
                        <label class="check" title="New ones too"><input v-model="every" type="checkbox"> every machine</label>
                        <label v-for="name of remotes" :key="name" class="check" :class="{off: every}"><input v-model="remotes_chosen" type="checkbox" :value="name" :disabled="every"> <span>{{ name }}</span><b v-if="(fence_answers[name] !== undefined)" :class="((fence_answers[name].said === null) ? 'ok' : 'warn')" :title="(fence_answers[name].said || 'ready to fence its terminals')">{{ (fence_answers[name].said === null) ? '✓' : '!' }}</b></label>
                    </div>
                    <p v-if="(remotes.length === 0)" class="muted">no machine yet</p>
                    <p v-if="(wrongs.machines !== undefined)" class="bad">{{ wrongs.machines }}</p>
                    <template v-for="row of fence_rows.filter(v => (v.said !== null))" :key="row.names">
                        <p class="svc-warn">{{ row.names }}: {{ row.said }}{{ (row.command === null) ? '' : '. Run there once:' }}</p>
                        <snippet v-if="(row.command !== null)" :text="row.command" prompt/>
                    </template>
                    <p v-if="fence_rows.some(v => (v.said !== null))"><button type="button" class="link" @click="fence_ask">Ask again</button></p>
                    <p v-for="text of machines_missing" :key="text" class="svc-warn">{{ text }}</p>
                </div>
            </section>
            <section class="card svc-set-card">
                <div class="svc-set-head"><b title="It names the token here and in the log"><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M3 12V4h8l10 10-8 8z"/><circle cx="7.5" cy="8.5" r="1.5"/></svg>Label</b></div>
                <div class="svc-set-rows">
                    <input v-model.trim="label" :class="{changed: (label !== began.label), wrong: (wrongs.label !== undefined)}" aria-label="Label" spellcheck="false" autocomplete="off">
                    <p v-if="(wrongs.label !== undefined)" class="bad">{{ wrongs.label }}</p>
                </div>
            </section>
        </div>
    </fieldset>
    </div>
    <!-- What the page puts under them: its history -->
    <slot/>
    <changes-bar v-if="(is_revoked === false)" :changes="changes" :saving="busy" :saved="saved_says" :note="note" :bad="bad">
        <button type="button" :disabled="busy" @click="click_cancel">Cancel</button>
        <button type="button" class="primary" title="Whoever holds the token goes on with this from the next request: the token stays the same" :disabled="busy" @click="click_save"><span v-if="busy" class="spin"/>{{ busy ? 'saving…' : 'Save' }}</button>
    </changes-bar>
</div>
`;

// What a token is for, may do and where: a new one's, step by step, or one there is, on its own
// page, changed in place, the token staying the same.
//
//     token       the token changed, as GET /api/v1/tokens gives it; null for a new one
//     remotes     the names of the machines there are
//     services    the app folders a versions right can be kept to
//     services_on the machine each of them is on, by its name
//
// Emits: made(answer), saved(answer): what the door answered; cancel, of a new one
const token_form = {
    template: `
<step-frame v-if="(token === null)" title="New token" :steps="steps" :step="step" :mode="mode" :can_next="step_ok.ok" :next_title="step_ok.why" :busy="busy" create_label="Make the token" @step="step_go" @mode="mode = $event" @typed="note = ''" @cancel="$emit('cancel')" @create="create_click">
    <template #who>
        <div class="sf-field">
            <label for="tk-label">Label</label>
            <input id="tk-label" ref="label" v-model.trim="label" placeholder="the agent of the notes project" spellcheck="false">
            <p class="sf-hint">it names the token here and in the log</p>
        </div>
    </template>
    <template #rights>
        <p v-if="(mode === 'page')" class="sf-hint">{{ RIGHTS_SAYS }}</p>
        <div class="tk-row">
            <button type="button" @click="click_all_read_only">All: read only</button>
            <span class="muted">every section to Read, Terminals to None</span>
        </div>
        <div class="sf-list sf-rights">
            <template v-for="section of sections" :key="section.value">
                <div class="sf-li">
                    <b>{{ section.label }}</b>
                    <span class="muted"><token-words :parts="token_section_said(section, form_item)"/></span>
                    <span class="seg" role="group" :aria-label="('What it may do with ' + section.label)">
                        <button v-for="level of section.levels" :key="level.value" type="button" :class="{on: (level.value === level_of(section))}" :aria-pressed="(level.value === level_of(section))" :title="level_said(section, level)" @click="click_level(section, level)">{{ level.label }}</button>
                    </span>
                </div>
                <div v-if="(section.value === folders_under)" class="sf-li tk-under sf-field">
                    <label for="tk-folders">Folders</label>
                    <textarea id="tk-folders" v-model="folders" rows="3" class="sf-mono" placeholder="~/visual-agency&#10;~/notes" spellcheck="false"></textarea>
                    <p v-if="(section.value === 'files')" class="sf-hint">One a line, the same on each machine; <code>~</code> is that machine's home. A folder not there yet is made when something is first written into it. A link inside that leads out is refused too.</p>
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
        <token-rights v-if="(mode === 'steps')" v-model:rights="rights_chosen" v-model:apps_own="apps_own" v-model:services_every="services_every" v-model:services_chosen="services_chosen" v-model:open="rights_open" :services="services"/>
    </template>
    <template #where>
        <div class="sf-list" role="group" aria-label="The machines it reaches">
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
        <token-rights v-if="(mode === 'page')" v-model:rights="rights_chosen" v-model:apps_own="apps_own" v-model:services_every="services_every" v-model:services_chosen="services_chosen" v-model:open="rights_open" :services="services"/>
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
        <span v-if="((step_ok.ok === false) && (note === '') && (mode === 'page'))" class="muted">{{ not_ready_said }}</span>
        <span :class="(bad ? 'bad' : 'muted')">{{ note }}</span>
    </template>
</step-frame>
${CARDS}
`,
    components: {'changes-bar': changes_bar, 'seg-choice': seg_choice, snippet, 'step-frame': step_frame, 'token-lines': token_lines, 'token-rights': token_rights, 'token-words': token_words},
    props: {
        token: {type: Object, default: null},
        remotes: {type: Array, required: true},
        services: {type: Array, required: true},
        services_on: {type: Object, required: true},
    },
    emits: ['cancel', 'made', 'saved'],
    data: function () {
        const token = (this.token === null) ? TOKEN_NEW : this.token;
        const fields = fields_from_token(token, this.remotes, this.services);
        return Object.assign({
            RIGHTS_SAYS,
            // The sections a token's rights are given by (token_sections)
            sections: token_sections,
            // The step a new one is at and how its form is shown
            step: 0,
            mode: 'steps',
            // Whether each machine can make its fence, as it said when it was asked last;
            // `fence_asking` while they are asked
            fence_answers: {},
            fence_asking: false,
            // The rights one by one are closed, but for a token whose app folders are gone: what it wants is there
            rights_open: token.rights.includes('versions') && (token.services.length > 0) && (fields.services_chosen.length === 0),
            // One there is, as its fields began: what is changed is told from this, and not from the
            // token, which is read again while its page is open
            began: fields,
            // Whether Save was pressed: what is wrong is said from then on
            tried: false,
            // What the bar says for a moment once it is saved, and how high it stood at most
            saved_says: '',
            bar_height: 0,
            busy: false,
            bad: false,
            note: '',
        }, fields);
    },
    computed: {
        folders_list: function () {
            return token_folders_named(this.folders);
        },
        // New versions with no app folder ticked yet, nor every one: of none
        versions_of_none: function () {
            return this.rights_chosen.includes('versions') && (this.services_every === false) && (this.services_chosen.length === 0);
        },
        // Each machine not ticked that app folders ticked are on: a new version goes there
        machines_missing: function () {
            if (this.is_revoked || this.every || this.services_every || (this.rights_chosen.includes('versions') === false)) {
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
            if (this.is_revoked || (this.fenced === false) || (this.folders_list.length === 0) || (remotes.length === 0)) {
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
        // Who for, its rights, its machines, then Check, which one page has beside it
        steps: function () {
            const out = [
                {key: 'who', name: 'Who for', question: 'Who is it for?', says: 'Who or what holds it: the agent of a project, a script, a person.', answer: this.label},
                {key: 'rights', name: 'Rights', question: 'What may it do?', says: RIGHTS_SAYS, answer: this.rights_text},
                {key: 'where', name: 'Where', question: 'On which machines?', says: 'What it may do, it may do on these.', answer: token_machines_said(this.form_item)},
            ];
            if (this.mode === 'steps') {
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
        // What the open step wants before Next
        step_ok: function () {
            const key = (this.mode === 'page') ? 'all' : this.steps[Math.min(this.step, this.steps.length - 1)].key;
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
        // What is to be put right first, by the field that wants it
        problems: function () {
            const out = {};
            if (this.label === '') {
                out.label = 'It wants a label first.';
            }
            if (this.rights_chosen.length === 0) {
                out.rights = 'It may do nothing yet: press a level in a section.';
            }
            if ((this.folders_under !== '') && (this.folders_list.length === 0)) {
                const [whose, under] = this.files_chosen ? ['files', 'Files'] : ['terminals', 'Terminals'];
                out.folders = (this.token === null) ? `Its ${whose} want a folder: one a line, under ${under}.` : `Its ${whose} want a folder.`;
            }
            else if (this.fenced && this.folders_list.some(v => RE_HOME.test(v))) {
                out.folders = 'A fence around a whole home keeps nothing apart: name folders in it.';
            }
            if (this.versions_of_none) {
                out.versions = 'Its new versions want an app folder: tick one under the rights one by one, or every one.';
            }

            // An app it makes runs on a machine, and with none it could make none
            if (this.rights_chosen.includes('app_folders') && (this.every === false) && (this.remotes_chosen.length === 0)) {
                out.machines = 'Its apps want a machine to run on: tick one, or every machine.';
            }
            return out;
        },
        // What its machines want
        where_wanting: function () {
            return this.problems.machines || '';
        },
        // What its label and its rights want
        rights_wanting: function () {
            const {label, rights, folders, versions} = this.problems;
            return label || rights || folders || versions || '';
        },
        is_revoked: function () {
            return (this.token !== null) && (typeof this.token.revoked_at === 'string');
        },
        // What is said on its page of what is wrong: nothing before Save was pressed
        wrongs: function () {
            return this.tried ? this.problems : {};
        },
        // Its folders as they are typed, a field each: one to type in where there is none
        folder_rows: function () {
            return this.folders.split('\n');
        },
        folders_title: function () {
            const same = 'The same paths on each machine, ~ that machine\'s home';
            return this.files_chosen ? `${same}. A folder not there yet is made when something is first written into it. A link inside that leads out is refused too` : `${same}, and there already`;
        },
        // The apps it made, where it is kept to those; null where it is not
        apps_made: function () {
            const makes = this.rights_chosen.includes('apps') || this.rights_chosen.includes('app_folders');
            return (makes && this.apps_own) ? this.token.apps : null;
        },
        // What Save would write, a change each; a new token changes nothing
        changes: function () {
            return (this.token === null) ? [] : token_changes_said(this.began, this);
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
        // The next change is not saved yet
        changes: function (changes) {
            if (changes.length > 0) {
                this.saved_says = '';
                this.$nextTick(this.bar_clear);
            }
        },
        // Why it was refused takes a line of the bar more
        note: function () {
            this.$nextTick(this.bar_clear);
        },
        // Revoked on its page: there is nothing to save any more
        is_revoked: function () {
            this.click_cancel();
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
        level_ticked: function (section) {
            return token_level_ticked(section, this);
        },
        // Its levels to press, and one more for a choice of rights that is none of them
        level_options: function (section) {
            const levels = section.levels.map(v => ({value: v.value, label: v.label, title: this.is_revoked ? undefined : this.level_said(section, v)}));
            return (this.level_ticked(section) === null) ? levels.concat([{value: 'some', label: 'Some', title: this.is_revoked ? undefined : 'Less than a level gives: the rights one by one'}]) : levels;
        },
        // What it holds of a section where that is no level, in a few words
        some_said: function (section) {
            const item = Object.assign({}, this.form_item, {apps: null});
            const held = (token_level_of(section, item) === 'none') ? [] : [text_of(token_section_brief(section, item)).replace(/^\w+: /, '')];
            return held.concat(((section.value === 'apps') && this.versions_of_none) ? ['new versions of no app yet'] : []).join(', ');
        },
        is_changed: function (section) {
            return token_level_ticked(section, this.began) !== this.level_ticked(section);
        },
        level_pick: function (section, value) {
            const level = section.levels.find(v => (v.value === value));
            if (level !== undefined) {
                this.click_level(section, level);
            }
        },
        folder_set: function (index, text) {
            this.folders = this.folder_rows.map((v, i) => (i === index) ? text : v).join('\n');
        },
        folder_drop: function (index) {
            this.folders = this.folder_rows.filter((_, i) => (i !== index)).join('\n');
        },
        // One more, the cursor in it
        click_folder: async function () {
            this.folders = `${this.folders}\n`;
            await this.$nextTick();
            this.$el.querySelector(`[data-row="${this.folder_rows.length - 1}"] input`).focus();
        },
        is_folder_new: function (text) {
            return (text.trim() !== '') && (token_folders_named(this.began.folders).includes(text.trim()) === false);
        },
        is_folder_wrong: function (text) {
            return (this.wrongs.folders !== undefined) && ((this.folders_list.length === 0) || RE_HOME.test(text.trim()));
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
        // Make the token; a step that wants something opens first
        create_click: async function () {
            if (this.ready === false) {
                if (this.mode === 'steps') {
                    this.step = (this.label === '') ? 0 : ((this.rights_wanting === '') ? 2 : 1);
                }
                return;
            }
            const answer = await this.write('POST', '/api/v1/tokens');
            if (answer !== null) {
                this.$emit('made', answer);
            }
        },
        // Everything typed and not saved is as it was
        click_cancel: function () {
            Object.assign(this, this.began);
            this.tried = false;
            this.note = '';
        },
        // Every change written at once. What is to be put right first is shown, and nothing is written; one
        // that is refused stays typed, and the bar says why.
        click_save: async function () {
            this.tried = true;
            if (this.ready === false) {
                this.rights_open = this.rights_open || this.versions_of_none;
                await this.$nextTick();
                this.bad = true;
                this.note = this.wrong_show() ? '' : this.not_ready_said;
                return;
            }
            const sent = Object.fromEntries(FIELDS.map(v => [v, this[v]]));
            const answer = await this.write('PUT', `/api/v1/tokens/${this.token.id}`);
            if (answer === null) {
                return;
            }

            // What was typed meanwhile is the next change
            const fields = fields_from_token(answer.item, this.remotes, this.services);
            for (const name of FIELDS.filter(v => (this[v] === sent[v]))) {
                this[name] = fields[name];
            }
            this.began = fields;
            this.tried = false;
            const aside = tokens_aside_said(answer);
            if (aside === '') {
                this.saved_say();
            }
            else {
                this.note = `Saved${aside}`;
            }
            this.$emit('saved', answer);
        },
        // Said, and taken away again: it stands over what is under it
        saved_say: function () {
            clearTimeout(this.saved_timer);
            this.saved_says = 'Saved';
            this.saved_timer = setTimeout(() => (this.saved_says = ''), SAVED_MS);
        },
        // The first field that is to be put right, in view and with the cursor in it; false for none there
        wrong_show: function () {
            const found = this.$el.querySelector('.tk-page .wrong');
            if (found === null) {
                return false;
            }
            found.scrollIntoView({block: 'center'});
            (found.matches('input') ? found : found.querySelector('input, button')).focus({preventScroll: true});
            return true;
        },
        // The bar comes with the first letter typed and grows with what is changed, and may come over the
        // very field: it goes above it
        bar_clear: async function () {
            const bar = this.$el.querySelector('.svc-set-bar');
            if (bar === null) {
                return;
            }
            const {height, top} = bar.getBoundingClientRect();
            this.bar_height = Math.max(this.bar_height, Math.round(height));
            await this.$nextTick();
            const field = this.$el.querySelector('.svc-set-cards :focus');
            if ((field !== null) && (field.getBoundingClientRect().bottom > top)) {
                field.dispatchEvent(new CustomEvent('place_moved'));
                field.scrollIntoView({block: 'nearest'});
            }
        },
        // The token written as the form has it: the answer, or null for one refused, said beside the button
        write: async function (method, url) {
            const {label, remotes, rights, folders, fence_with, services, apps_own} = this.form_item;
            this.busy = true;
            this.bad = false;
            this.note = '';
            try {
                return await control_call(url, method, {label, remotes, rights, folders, fence_with, services, apps_own});
            }
            catch (error) {
                this.bad = true;
                this.note = error.message;
                return null;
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
        clearTimeout(this.saved_timer);
    },
};

// A token as the form has it: what is typed and ticked, of the machines and the app folders that are there
function fields_from_token(token, remotes, services)
{
    return {
        label: token.label,
        every: token.remotes.includes('*'),
        remotes_chosen: token.remotes.filter(v => remotes.includes(v)),
        rights_chosen: token.rights.slice(),
        // A folder a line
        folders: token.folders.join('\n'),
        // What its fence has besides the folders
        fence_with: token.fence_with.slice(),
        // Its versions right is of the app folders ticked, or of every one, a tick of its own:
        // kept to none, as serviceman has it, is every one
        services_every: token.rights.includes('versions') && (token.services.length === 0),
        services_chosen: token.services.filter(v => services.includes(v)),
        // Its apps right kept to the apps it makes: one given the right now starts kept
        apps_own: (token.rights.includes('apps') || token.rights.includes('app_folders')) ? token.apps_own : true,
    };
}

function text_of(parts)
{
    return parts.map(v => (v.name === undefined) ? v : v.name).join('');
}

export default token_form;
