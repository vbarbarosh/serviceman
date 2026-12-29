import control_call from './control_call.js';
import step_frame from './step_frame.js';
import token_level_of from './token_level_of.js';
import token_machines_said from './token_machines_said.js';
import token_section_set from './token_section_set.js';
import token_sections from './token_sections.js';
import token_sections_said from './token_sections_said.js';

// What each right lets a token do, in a few words
const RIGHTS_SAID = {
    status: 'its machines and what runs on them',
    metrics: 'the charts: CPU, memory, disk, network; the uptime by day',
    processes: 'the process list',
    ports: 'the ports it listens on',
    disks: 'its disks and how full they are',
    packages: 'what is installed, and what waits to be',
    containers: 'its docker containers',
    vulnerabilities: 'the critical CVEs that hit it',
    files_read: 'list, read, download and watch the files within the folders below',
    files: 'the file manager, within the folders below and nothing above them: read and write',
    terminals: 'list, make, join and end its kept terminals: a shell on the machine',
    apps_read: 'list the apps: each one\'s name, kind and address',
    apps: 'send an app of files, new or a new version, as a zip, and list them: serviceman serves each at an address of its own',
    app_folders: 'make a small web app on it, as a zip, in a container that sees the app\'s own folder alone; list those apps, send their new versions, start, stop and remove them',
    versions: 'send a new version of an app folder on it, as a zip: curl -T app.zip',
    forwards_read: 'read the forwards between its machines',
    forwards: 'read and write the forwards between its machines: a way to what listens there, as ssh -L',
};

// Names in a sentence: "shop, wiki and blog"
const NAMES = new Intl.ListFormat('en-GB', {type: 'conjunction'});

// A new token's answers before any is given
const TOKEN_NEW = {label: '', remotes: [], rights: [], folders: [], services: [], apps_own: true};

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
<step-frame :title="((token === null) ? 'New token' : ('Change ' + token.label))" :steps="steps" :step="step" :mode="mode_shown" :switchable="(token === null)" :can_next="step_ok.ok" :next_title="step_ok.why" :busy="busy" :create_label="((token === null) ? 'Make the token' : 'Save the changes')" @step="step_go" @mode="mode = $event" @typed="note = ''" @cancel="$emit('cancel')" @create="create_click">
    <template #who>
        <div class="sf-field">
            <label for="tk-label">Label</label>
            <input id="tk-label" ref="label" v-model.trim="label" placeholder="the agent of the notes project" spellcheck="false">
            <p class="sf-hint">{{ (token === null) ? 'it names the token here and in the log' : 'The token stays the same: whoever holds it goes on with what is given here from the next request.' }}</p>
        </div>
    </template>
    <template #rights>
        <div class="tk-row">
            <button type="button" @click="click_all_read_only">All: read only</button>
            <span class="muted">each section to read, Terminals to none</span>
        </div>
        <div class="sf-list sf-rights">
            <template v-for="section of sections" :key="section.value">
                <div class="sf-li">
                    <b>{{ section.label }}</b>
                    <span class="muted"><template v-if="(level_of(section) === 'fine')">ticked: {{ format_rights_ticked(section) }} · </template>{{ section.said }}<template v-if="(section.read === null)"> · {{ section.no_read }}</template><template v-if="(section.write === null)"> · {{ section.no_write }}</template></span>
                    <button type="button" class="link tk-fine" :class="{on: (level_of(section) === 'fine')}" :aria-expanded="fine_open.includes(section.value)" :title="('The rights of ' + section.label + ' one by one')" @click="click_fine(section)">fine {{ fine_open.includes(section.value) ? '▾' : '▸' }}</button>
                    <span class="seg" role="group" :aria-label="('What it may do with ' + section.label)">
                        <button type="button" :class="{on: (level_of(section) === 'none')}" :aria-pressed="(level_of(section) === 'none')" @click="click_level(section, 'none')">None</button>
                        <button type="button" :class="{on: (level_of(section) === 'read')}" :aria-pressed="(level_of(section) === 'read')" :disabled="(section.read === null)" :title="section.no_read" @click="click_level(section, 'read')">Read</button>
                        <button type="button" :class="{on: (level_of(section) === 'write')}" :aria-pressed="(level_of(section) === 'write')" :disabled="(section.write === null)" :title="section.no_write" @click="click_level(section, 'write')">Write</button>
                    </span>
                </div>
                <div v-if="fine_open.includes(section.value)" class="sf-li tk-under tk-checks">
                    <label v-for="right of section.rights" :key="right" class="check"><input type="checkbox" :checked="is_right_held(section, right)" :disabled="is_right_under(section, right)" @change="change_right(right)"> <span><b>{{ right }}</b> {{ said_of(right) }}<template v-if="is_right_under(section, right)">; {{ section.under[right] }} holds it</template></span></label>
                </div>
                <div v-if="((section.value === 'files') && files_chosen)" class="sf-li tk-under sf-field">
                    <label for="tk-folders">Folders</label>
                    <textarea id="tk-folders" v-model="folders" rows="3" class="sf-mono" placeholder="~/visual-agency&#10;~/notes" spellcheck="false"></textarea>
                    <p class="sf-hint">One a line, the same on each of its machines; <code>~</code> is that machine's home. A folder not there yet is made when something is first written into it. A link inside that leads out is refused too.</p>
                </div>
                <div v-if="(['apps', 'app_folders'].includes(section.value) && rights_chosen.includes(section.value))" class="sf-li tk-under tk-checks">
                    <label class="check"><input type="checkbox" v-model="apps_own"> <span><b>only the apps it makes</b> a new name, then that app's new versions; an app someone else has, yours or another token's, is refused</span></label>
                </div>
                <div v-if="((section.value === 'versions') && rights_chosen.includes('versions'))" class="sf-li tk-under tk-checks" role="group" aria-label="The app folders it sends new versions of">
                    <label class="check"><input v-model="services_every" type="checkbox"> <span><b>every app folder</b> on its machines, new ones too</span></label>
                    <label v-for="name of services" :key="name" class="check" :class="{off: services_every}"><input v-model="services_chosen" type="checkbox" :value="name" :disabled="services_every"> {{ name }}</label>
                    <span v-if="(services.length === 0)" class="muted">no app folder yet</span>
                </div>
            </template>
        </div>
    </template>
    <template #where>
        <div class="sf-list" role="group" aria-label="The machines it reaches">
            <label class="sf-li" :class="{on: every}"><input v-model="every" type="checkbox"><b>every machine</b><span class="muted">new ones too</span></label>
            <label v-for="name of remotes" :key="name" class="sf-li" :class="{on: (every === false) && remotes_chosen.includes(name), off: every}"><input v-model="remotes_chosen" type="checkbox" :value="name" :disabled="every"><b>{{ name }}</b></label>
        </div>
        <p v-if="(remotes.length === 0)" class="sf-hint">no machine yet</p>
        <p v-for="text of machines_missing" :key="text" class="sf-hint warn">{{ text }}</p>
    </template>
    <template #check>
        <div class="check-rows">
            <div v-for="row of check_rows" :key="row.key" class="check-row">
                <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true" v-html="row.icon"/>
                <span class="cr-text"><span>{{ row.title }}</span><span class="muted">{{ row.text }}</span></span>
                <button type="button" class="link" @click="step = row.step">Change</button>
            </div>
        </div>
    </template>
    <template #summary>
        <p v-for="row of check_rows" :key="row.key" class="sum-line"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true" v-html="row.icon"/><span>{{ row.text || 'nothing yet' }}</span></p>
    </template>
    <template #note>
        <span v-if="((step_ok.ok === false) && (note === '') && (mode_shown === 'page'))" class="muted">{{ not_ready_said }}</span>
        <span :class="(bad ? 'bad' : 'muted')">{{ note }}</span>
    </template>
</step-frame>
`,
    components: {'step-frame': step_frame},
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
            // The sections a token's rights are given by (token_sections)
            sections: token_sections,
            // The step a new one is at and how its form is shown
            step: 0,
            mode: 'steps',
            label: token.label,
            every: token.remotes.includes('*'),
            remotes_chosen: token.remotes.filter(v => (v !== '*')),
            rights_chosen: token.rights.slice(),
            // The sections whose rights show one by one, by value: one given a choice of its
            // rights shows them, ticked as they are
            fine_open: token_sections.filter(v => (token_level_of(v, token.rights) === 'fine')).map(v => v.value),
            folders: token.folders.join('\n'),
            // Its versions right is of the app folders ticked, or of every one, a tick of its own:
            // kept to none, as serviceman has it, is every one. One that is gone is ticked no more.
            services_every: token.rights.includes('versions') && (token.services.length === 0),
            services_chosen: token.services.filter(v => this.services.includes(v)),
            // Its apps right kept to the apps it makes: one given the right now starts kept
            apps_own: (token.rights.includes('apps') || token.rights.includes('app_folders')) ? token.apps_own : true,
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
        // Who for, its rights, its machines, then Check; an edit is one page of the first three
        steps: function () {
            const out = [
                {key: 'who', name: 'Who for', question: 'Who is it for?', says: 'Who or what holds it: the agent of a project, a script, a person.', answer: this.label},
                {key: 'rights', name: 'Rights', question: 'What may it do?', says: 'Section by section; it never touches the secrets, the config or another token.', answer: this.rights_text},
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
            return {label: this.label, remotes: this.every ? ['*'] : this.remotes_chosen, rights, folders: this.folders_list, services: this.services_every ? [] : this.services_chosen, apps_own: this.apps_own, apps: (this.token === null) ? null : this.token.apps};
        },
        rights_text: function () {
            return token_sections_said(this.form_item).map(v => `${v.said}${v.more}${v.names.join(', ')}`).join(' · ');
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
                return 'Its apps want a machine to run on: one ticked under Where, or every one.';
            }
            return '';
        },
        // What its label and its rights want
        rights_wanting: function () {
            if (this.label === '') {
                return 'It wants a label first.';
            }
            if (this.rights_chosen.length === 0) {
                return 'It wants a right first: a section set to read or write.';
            }
            if (this.files_chosen && (this.folders_list.length === 0)) {
                return 'Its files want a folder: one a line, under Files.';
            }
            if (this.versions_of_none) {
                return 'Its new versions want an app folder: one ticked under New versions, or every one.';
            }
            return '';
        },
    },
    methods: {
        said_of: function (right) {
            return (RIGHTS_SAID[right] === undefined) ? '' : RIGHTS_SAID[right];
        },
        level_of: function (section) {
            return token_level_of(section, this.rights_chosen);
        },
        // The rights of a section given a choice of them, as its fine ticks show them
        format_rights_ticked: function (section) {
            return section.rights.filter(v => this.is_right_held(section, v)).join(', ');
        },
        // A read alone ticked by the right it is under, which holds it too: files_read by files
        is_right_under: function (section, right) {
            return (section.under[right] !== undefined) && this.rights_chosen.includes(section.under[right]);
        },
        is_right_held: function (section, right) {
            return this.rights_chosen.includes(right) || this.is_right_under(section, right);
        },
        click_level: function (section, level) {
            this.rights_chosen = token_section_set(this.rights_chosen, section, level);
        },
        click_all_read_only: function () {
            let rights = this.rights_chosen;
            for (const section of token_sections) {
                rights = token_section_set(rights, section, (section.read === null) ? 'none' : 'read');
            }
            this.rights_chosen = rights;
        },
        click_fine: function (section) {
            const open = this.fine_open.includes(section.value);
            this.fine_open = open ? this.fine_open.filter(v => (v !== section.value)) : this.fine_open.concat([section.value]);
        },
        change_right: function (right) {
            const chosen = this.rights_chosen.includes(right);
            this.rights_chosen = chosen ? this.rights_chosen.filter(v => (v !== right)) : this.rights_chosen.concat([right]);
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
            const {label, remotes, rights, folders, services, apps_own} = this.form_item;
            const body = {label, remotes, rights, folders, services, apps_own};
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
};

export default token_form;
