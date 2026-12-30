import app_files_pick from './app_files_pick.js';
import app_host_of from './app_host_of.js';
import app_name_field from './app_name_field.js';
import app_name_free from './app_name_free.js';
import app_name_of from './app_name_of.js';
import app_name_wrong from './app_name_wrong.js';
import format_bytes from './format_bytes.js';
import machine_tile from './machine_tile.js';
import step_frame from './step_frame.js';

// An Adminer, from 5 on, is one file of this namespace
const RE_ADMINER = /\bnamespace\s+Adminer\s*;/;

// The file's name as serviceman takes it (app_php_put), and what it is cut from for the app's
const RE_FILE = /^[A-Za-z0-9][A-Za-z0-9._-]*\.php$/;
const RE_PHP = /\.php$/i;

// A new app from a PHP file, step by step: the file, the machine it runs on, its name.
// serviceman makes it an app folder of its own there, run in its PHP image by PHP's own server,
// every request going to the file; the first start on a machine makes that image, a minute or
// two. An Adminer is said so: its page gives it the database it opens on.
//
//     given      the file dropped or picked on Services, null when the form was opened by its address:
//                it asks for one then
//     remotes    every machine, for its docker
//     tiles      the same, as machine_tiles makes them
//     names      the names every service has
//     suffix     what an app's address has after its name: localhost
//
// Emits: made(said), what was answered; cancel
const app_php_add = {
    template: `
<step-frame says="One PHP file as an app of its own, run by PHP 8.4 on one of your machines." :steps="steps" :step="step" :mode="mode" :can_next="step_ok.ok" :next_title="step_ok.why" :busy="busy" create_label="Make the app" busy_label="Sending…" @step="step_go" @mode="mode = $event" @typed="note = ''" @cancel="$emit('cancel')" @create="make">
    <template #file>
        <div class="sf-drop" :class="{dropping: is_over}" @dragover.prevent="is_over = true" @dragleave="is_over = false" @drop.prevent="file_dropped">
            <button type="button" @click="$refs.file.click()">{{ (file === null) ? 'Pick a .php file…' : 'Another file…' }}</button>
            <input ref="file" type="file" accept=".php" hidden @change="file_picked">
            <p v-if="(file !== null)"><code>{{ file.name }}</code> <span class="muted">{{ format_bytes(file.size) }}</span></p>
            <p v-else class="muted">or drop it here</p>
        </div>
        <p v-if="((drop_said !== '') || is_file_wrong)" class="sf-hint bad">{{ drop_said || file_wrong }}</p>
        <p v-if="is_adminer" class="sf-info"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true" v-html="INFO_ICON"/><span>{{ ADMINER_SAID }}</span></p>
    </template>
    <template #machine>
        <div v-if="(machines.length > 0)" class="machine-cards" role="radiogroup" aria-label="The machine it runs on">
            <machine-tile v-for="item of machines" :key="item.value" :item="item" :on="(item.value === remote)" :disabled="item.away" :title="item.why" @click="remote = item.value"/>
        </div>
        <p v-else class="sf-hint">No machine yet. It runs where an agent is: add a remote first.</p>
        <p class="sf-hint">Its first start on a machine makes serviceman's PHP image there, a minute or two.</p>
    </template>
    <template #name>
        <app-name-field :model-value="name" :wrong="name_wrong" :suffix="suffix" placeholder="adminer" @update:model-value="name_typed" @enter="go_on"/>
    </template>
    <template #check>
        <div class="check-rows">
            <div v-for="line of lines" :key="line.key" class="check-row">
                <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true" v-html="line.icon"/>
                <span class="cr-text"><span>{{ line.text }}</span><span class="muted">{{ line.note }}</span></span>
                <button type="button" class="link" @click="step = steps.findIndex(v => (v.key === line.key))">Change</button>
            </div>
        </div>
        <p v-if="is_adminer" class="sf-info"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true" v-html="INFO_ICON"/><span>{{ ADMINER_SAID }}</span></p>
    </template>
    <template #summary>
        <p v-for="line of lines" :key="line.key" class="sum-line"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true" v-html="line.icon"/><span>{{ line.text }}<template v-if="(line.note !== '')">, {{ line.note }}</template></span></p>
    </template>
    <template #note>
        <span class="bad">{{ note }}</span>
    </template>
</step-frame>
`,
    components: {'app-name-field': app_name_field, 'machine-tile': machine_tile, 'step-frame': step_frame},
    props: {
        given: {type: Object, default: null},
        remotes: {type: Array, required: true},
        tiles: {type: Array, required: true},
        names: {type: Array, required: true},
        suffix: {type: String, required: true},
    },
    emits: ['cancel', 'made'],
    data: function () {
        // name_kept: the name follows the file until it is typed; is_adminer: read from the file;
        // drop_said: what was dropped, when it was no one file
        return {ADMINER_SAID, INFO_ICON: ICONS.info, file: null, name: '', name_kept: false, remote: '', is_adminer: false, is_over: false, drop_said: '', step: 0, mode: 'steps', busy: false, note: ''};
    },
    computed: {
        // The file, the machine, the name, then Check, which on one page is the summary beside it
        steps: function () {
            const out = [
                {key: 'file', name: 'File', question: 'Which PHP file?', says: 'One file is the whole app: PHP\'s own server gives it every request.', answer: (this.file === null) ? '' : this.file.name},
                {key: 'machine', name: 'Machine', question: 'Which machine runs it?', says: 'In PHP 8.4, with the drivers of MySQL and PostgreSQL; one online, with docker.', answer: this.remote},
                {key: 'name', name: 'Name', question: 'What is it called?', says: 'Its address is named after it.', answer: this.name},
            ];
            if (this.mode === 'steps') {
                out.push({key: 'check', name: 'Check', question: 'Check, then make it', says: 'It is an app folder of its own on that machine, and starts on its first visit.', answer: ''});
            }
            return out;
        },
        // Each machine, and why it cannot run this one: offline, or no docker its agent reaches
        machines: function () {
            const without = this.remotes.filter(v => ((v.machine === null) || (v.machine === undefined) || (v.machine.docker === null) || (v.machine.docker_socket === null))).map(v => v.name);
            return this.tiles.map(function (v) {
                if (v.away) {
                    return Object.assign({}, v, {why: 'offline'});
                }
                return without.includes(v.value) ? Object.assign({}, v, {why: 'with no docker its agent reaches', lines: [v.lines[0], 'with no docker its agent reaches'], meter: null, away: true}) : Object.assign({}, v, {why: ''});
            });
        },
        file_wrong: function () {
            if (this.file === null) {
                return 'A .php file first';
            }
            return RE_FILE.test(this.file.name) ? '' : `${this.file.name} is not taken: one .php file, its name letters, digits, ., - and _`;
        },
        is_file_wrong: function () {
            return (this.file !== null) && (this.file_wrong !== '');
        },
        machine_wrong: function () {
            if (this.machines.every(v => v.away)) {
                return 'No machine can run it now: it needs one online, with docker';
            }
            const found = this.machines.find(v => (v.value === this.remote));
            if (found === undefined) {
                return 'A machine first';
            }
            return found.away ? `${this.remote} is ${found.why}: another machine` : '';
        },
        // On its way its name is its own, though serviceman may list it before it answers
        name_wrong: function () {
            return this.busy ? '' : app_name_wrong(this.name, this.names);
        },
        // What is still missing or wrong, by its step, in their order
        waits: function () {
            return [{key: 'file', text: this.file_wrong}, {key: 'machine', text: this.machine_wrong}, {key: 'name', text: this.name_wrong}].filter(v => (v.text !== ''));
        },
        // What the open step wants before Next; on one page and at Check, all of them
        step_ok: function () {
            const key = this.steps[Math.min(this.step, this.steps.length - 1)].key;
            const wait = this.waits.find(v => ((this.mode === 'page') || (key === 'check') || (v.key === key)));
            return (wait === undefined) ? {ok: true, why: ''} : {ok: false, why: wait.text};
        },
        // What it comes to, a line a step
        lines: function () {
            const file = this.file;
            const found = this.machines.find(v => (v.value === this.remote));
            return [
                {key: 'file', icon: ICONS.file, text: (file === null) ? 'No file yet' : file.name, note: (file === null) ? '' : format_bytes(file.size)},
                {key: 'machine', icon: (found === undefined) ? ICONS.machine : found.icon, text: (this.remote === '') ? 'No machine yet' : `Runs on ${this.remote}`, note: 'in PHP 8.4, by its docker'},
                {key: 'name', icon: ICONS.name, text: this.name || 'No name yet', note: (this.name === '') ? '' : `opens at ${app_host_of(this.name, this.suffix)}`},
            ];
        },
    },
    methods: {
        format_bytes,
        step_go: function (index) {
            if ((index > this.step) && (this.step_ok.ok === false)) {
                return;
            }
            this.step = index;
        },
        // Enter in a field: on to the next step, or Make where all of them are on one page
        go_on: function () {
            if (this.mode === 'steps') {
                this.step_go(this.step + 1);
                return;
            }
            this.make();
        },
        name_typed: function (name) {
            this.name = name;
            this.name_kept = true;
        },
        file_picked: async function (event) {
            const file = event.target.files[0];
            event.target.value = '';
            await this.file_take(file);
        },
        file_dropped: async function (event) {
            this.is_over = false;
            const given = await app_files_pick(event.dataTransfer);
            if ((given !== null) && (given.file === undefined)) {
                this.drop_said = `${(given.several === undefined) ? 'A folder was' : `${given.several} things were`} dropped: drop one .php file`;
                return;
            }
            await this.file_take((given === null) ? undefined : given.file);
        },
        // The app's file: its name gives the app's, and what is in it says whether it is Adminer
        file_take: async function (file) {
            if (file === undefined) {
                return;
            }
            this.file = file;
            this.drop_said = '';
            this.is_adminer = false;
            if (this.name_kept === false) {
                this.name = app_name_free(app_name_of(file.name.replace(RE_PHP, '')), this.names);
            }
            const text = await file.text();
            if (this.file === file) {
                this.is_adminer = RE_ADMINER.test(text);
            }
        },
        make: async function () {
            if (this.busy) {
                return;
            }
            if (this.waits.length > 0) {
                this.note = this.waits[0].text;
                return;
            }
            this.busy = true;
            this.note = '';
            try {
                const url = `/api/v1/apps/${encodeURIComponent(this.name)}/php?remote=${encodeURIComponent(this.remote)}&file=${encodeURIComponent(this.file.name)}`;
                const answer = await fetch(url, {method: 'PUT', body: this.file});
                const said = await answer.json().catch(() => ({}));
                if (answer.ok === false) {
                    throw new Error(said.error || `serviceman answered ${answer.status}`);
                }
                this.$emit('made', said);
            }
            catch (error) {
                this.note = error.message;
                this.busy = false;
            }
        },
    },
    // Given its file, it asks where it runs first: the file is a step done, to go back to
    created: function () {
        const free = this.machines.find(v => (v.away === false));
        this.remote = (free === undefined) ? '' : free.value;
        if (this.given !== null) {
            this.file_take(this.given);
            this.step = (this.file_wrong === '') ? 1 : 0;
        }
    },
};

const ADMINER_SAID = 'It is Adminer: give it a database on its page, and it opens on it, logged in, for whoever its wall lets in.';

// The insides of 24x24 stroked svgs
const ICONS = {
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>',
    file: '<path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5"/>',
    machine: '<rect x="3" y="4" width="18" height="7" rx="1.5"/><rect x="3" y="13" width="18" height="7" rx="1.5"/><path d="M7 7.5h.01M7 16.5h.01"/>',
    name: '<path d="M3 12V4h8l10 10-8 8z"/><circle cx="7.5" cy="8.5" r="1.5"/>',
};

export default app_php_add;
