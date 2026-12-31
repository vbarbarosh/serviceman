import app_entries_read from './app_entries_read.js';
import app_files_pick from './app_files_pick.js';
import app_files_send from './app_files_send.js';
import app_folder_read from './app_folder_read.js';
import app_setup_line from './app_setup_line.js';
import app_setup_text from './app_setup_text.js';
import app_zip_read from './app_zip_read.js';
import brought_from_forwards from './brought_from_forwards.js';
import brought_said from './brought_said.js';
import clamp from './clamp.js';
import code_lines from './code_lines.js';
import compose_from_image from './compose_from_image.js';
import compose_port_said from './compose_port_said.js';
import control_call from './control_call.js';
import copy_progress from 'file_manager/copy_progress.js';
import docker_run_parse from './docker_run_parse.js';
import folder_field from './folder_field.js';
import folder_found_said from './folder_found_said.js';
import format_bytes from './format_bytes.js';
import forwards_from_brought from './forwards_from_brought.js';
import github_address_parse from './github_address_parse.js';
import kvm_said from './kvm_said.js';
import machine_card from './machine_card.js';
import machine_tile from './machine_tile.js';
import plural from './plural.js';
import remote_fs_base from './remote_fs_base.js';
import secret_name_said from './secret_name_said.js';
import secret_rows_write from './secret_rows_write.js';
import seg_choice from './seg_choice.js';
import service_cards_laid from './service_cards_laid.js';
import service_changes_said from './service_changes_said.js';
import service_command_diff from './service_command_diff.js';
import service_command_join from './service_command_join.js';
import service_command_lines from './service_command_lines.js';
import service_from_form from './service_from_form.js';
import service_keeps_said from './service_keeps_said.js';
import service_kind from './service_kind.js';
import settled from './settled.js';
import snippet from './snippet.js';
import state_read from './state_read.js';
import step_frame from './step_frame.js';
import wall_select from './wall_select.js';

// What a service can be, in the order the question is worth asking
const KINDS = ['docker', 'shell', 'external', 'files'];

const KIND_WORDS = {
    docker: 'an agent runs it and stops it on the machine you name',
    shell: 'a command line kept alive on a machine of yours',
    external: 'serviceman only gives it an address, and never starts it',
    files: 'a page or an app with no server: serviceman serves its folder itself',
};

const KIND_NAMES = {
    docker: 'A docker image',
    shell: 'A program',
    external: 'Something already running',
    files: 'A folder of files',
};

// What the short form makes: an image, an app folder, a program of one shape, or a proxy into
// a socket file. bin/run serves it on PORT; bin/configure, then bin/build, for those it has, set
// it up once before the first run. A proxy's app listens on a socket file serviceman passes every
// request into; serviceman never starts or stops it.
const SHORT_KINDS = ['docker', 'shell', 'external'];

const SHORT_NAMES = {
    docker: 'A docker image',
    shell: 'An app folder',
    external: 'A proxy',
};

const SHORT_WORDS = {
    docker: 'an agent runs it and stops it on the machine you name',
    shell: 'its folder or a .zip of it, with bin/run, from this computer',
    external: 'its app listens on a socket file, in serviceman\'s own folder or on a machine; serviceman passes requests into it',
};

// What a new service can be, the first step's tiles: each the kind of service it makes (type), and
// for a database the Databases page, where one is brought up. `like` is a service of that kind,
// for its icon (service_kind); a database has its own.
const WHAT = [
    {key: 'docker', type: 'docker', name: 'Docker image', says: 'an image from a registry', like: {type: 'docker'}},
    {key: 'app', type: 'shell', name: 'App folder', says: 'a folder with bin/run or compose.yaml', like: {type: 'shell', app_folder: {}}},
    {key: 'program', type: 'shell', name: 'Program', says: 'a command kept alive', like: {type: 'shell', app_folder: null}},
    {key: 'files', type: 'files', name: 'Folder of files', says: 'pages, no server', like: {type: 'files'}},
    {key: 'database', type: null, name: 'Database', says: 'PostgreSQL, MySQL…', like: null, icon: '<ellipse cx="12" cy="5.5" rx="7.5" ry="2.5"/><path d="M4.5 5.5v13c0 1.4 3.4 2.5 7.5 2.5s7.5-1.1 7.5-2.5v-13"/><path d="M4.5 12c0 1.4 3.4 2.5 7.5 2.5s7.5-1.1 7.5-2.5"/>'},
    {key: 'socket', type: 'external', name: 'App on a socket', says: 'it listens on a file', like: {type: 'external', socket: 'x'}},
    {key: 'external', type: 'external', name: 'Already running', says: 'only an address', like: {type: 'external', socket: null}},
];

// The second step of each, as its bar names it and asks it
const SOURCE_STEP = {
    docker: {name: 'Image', question: 'Which image?', says: 'Its name on Docker Hub or a registry of yours.'},
    app: {name: 'Folder', question: 'Which app folder?', says: 'Its folder on this computer with bin/run or compose.yaml in it, or a .zip of it: serviceman copies it to its machine.'},
    program: {name: 'Command', question: 'What runs it?', says: 'The line it is started with, kept alive on its machine.'},
    files: {name: 'Folder', question: 'Which folder does it serve?', says: 'A folder of serviceman\'s own machine: serviceman serves its files itself, nothing runs.'},
    socket: {name: 'Socket', question: 'Which socket does it listen on?', says: 'The file its app listens on; serviceman passes every request into it.'},
    external: {name: 'Answers at', question: 'Where does it answer already?', says: 'Where it answers now; serviceman only gives it an address and passes requests on.'},
};

// What the machine step says when there is no machine yet, for each kind that runs on one
const NO_MACHINE_SAYS = {
    docker: 'A docker image runs on a machine of yours.',
    app: 'An app folder runs on a machine of yours.',
    program: 'A program runs on a machine of yours.',
};

// The icons of a machine, of a tag of machines and of a wall, the inside of a 24x24 stroked svg
const MACHINE_ICON = '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>';
const TAG_ICON = '<path d="M3 12V4h8l10 10-8 8z"/><circle cx="7.5" cy="8.5" r="1.5"/>';
const SHIELD_ICON = '<path d="M12 3l7 3v5c0 4.5-3 8.3-7 10-4-1.7-7-5.5-7-10V6z"/>';
const GLOBE_ICON = '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3z"/>';
// The icons of the rest at their defaults: its data, when it runs, its copies
const REST_ICONS = {
    keep: '<ellipse cx="12" cy="5.5" rx="7.5" ry="2.5"/><path d="M4.5 5.5v13c0 1.4 3.4 2.5 7.5 2.5s7.5-1.1 7.5-2.5v-13"/>',
    policy: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    scale: '<rect x="8" y="8" width="12" height="12" rx="1.5"/><path d="M4 16V5.5A1.5 1.5 0 0 1 5.5 4H16"/>',
};

// Which step each thing that can be wrong is fixed in
const STEP_PROBLEMS = {source: ['name', 'port', 'cwd', 'command', 'upstream', 'socket'], machine: ['places'], address: ['hosts']};

// The ports an app folder is given, the first one free from here: well away from serviceman's
// own and from what most dev servers take
const APP_PORT_FIRST = 8080;

// The answers to "sleep after" that are worth one click
const IDLE_STEPS = ['5m', '10m', '1h'];

// The policy of a service that says nothing of its own, where the config's `defaults` say nothing
// either
const POLICY_DEFAULTS = {start: 'on_demand', restart: 'on_failure', stop_after_idle: '10m', start_tries: 2, start_timeout: '120s', request_timeout: '60s'};

// A service is read top to bottom in these cards, on its page and while it is made. `must` is
// what a new one cannot do without; the rest open closed, on serviceman's defaults.
const SECTIONS = [
    {id: 'name', title: 'Name', kinds: ['docker', 'shell', 'external', 'files'], must: true, icon: '<path d="M3 12V4h8l10 10-8 8z"/><circle cx="7.5" cy="8.5" r="1.5"/>'},
    {id: 'runs', title: 'What runs', kinds: ['docker', 'shell', 'external', 'files'], must: true, icon: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 9l3 3-3 3M12 15h5"/>'},
    {id: 'where', title: 'Where it runs', kinds: ['docker', 'shell', 'external'], must: true, icon: '<rect x="3" y="4" width="18" height="7" rx="1.5"/><rect x="3" y="13" width="18" height="7" rx="1.5"/>'},
    {id: 'address', title: 'Addresses', kinds: ['docker', 'shell', 'external', 'files'], must: true, icon: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3z"/>'},
    {id: 'ports', title: 'Its port on another machine', kinds: ['shell'], must: false, icon: '<path d="M4 12h16M14 6l6 6-6 6"/>'},
    {id: 'keep', title: 'Storage and secrets', kinds: ['docker', 'shell'], must: false, icon: '<ellipse cx="12" cy="5.5" rx="7.5" ry="2.5"/><path d="M4.5 5.5v13c0 1.4 3.4 2.5 7.5 2.5s7.5-1.1 7.5-2.5v-13"/>'},
    {id: 'policy', title: 'When it runs', kinds: ['docker', 'shell'], must: false, icon: '<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M9 3v4M15 3v4"/>'},
    {id: 'scale', title: 'Copies', kinds: ['docker'], must: false, icon: '<rect x="8" y="8" width="12" height="12" rx="1.5"/><path d="M4 16V5.5A1.5 1.5 0 0 1 5.5 4H16"/>'},
];

// The cards of a docker service kept as a folder that its compose file holds instead: what it
// keeps and its copies
const COMPOSE_OWNS = ['keep', 'scale'];

// What each part of a service is in the model: what a save does to it goes by the parts it changes
const SECTION_FIELDS = {
    name: ['name', 'title', 'type'],
    runs: ['image', 'port', 'network', 'init', 'prepull', 'env', 'env_kept', 'command', 'user', 'devices', 'cwd', 'install', 'update', 'stop', 'uninstall', 'upstream', 'socket', 'folder', 'github'],
    where: ['places'],
    address: ['hosts', 'strip_prefix', 'redirect', 'auth'],
    ports: ['brought'],
    keep: ['volumes', 'secrets'],
    policy: ['start', 'restart', 'stop_after_idle', 'never_stop', 'start_timeout', 'stop_timeout', 'request_timeout', 'never_request_timeout', 'start_tries'],
    scale: ['min', 'max', 'concurrency', 'warmup_queue', 'warmup_wait', 'scale_down_after', 'prepull', 'autoscale', 'busy_up', 'up_for', 'busy_down', 'down_for', 'cool_down'],
};

// Which part each thing that can be wrong is in
const SECTION_PROBLEMS = {
    name: ['name'],
    runs: ['image', 'port', 'command', 'env', 'upstream', 'socket', 'github'],
    where: ['places'],
    address: ['hosts'],
    ports: ['brought'],
    keep: ['places', 'secrets'],
};

// The cards the page may put among those of Settings, each a slot of its name
const BESIDE = ['doors', 'github', 'script'];

// The cards of Settings: what each is called, its icon, and the kinds of service whose card has a
// More. The names and icons are those a new one is made with, but for its port on another machine
const VARIABLES_ICON = '<path d="M8 21s-4-3-4-9 4-9 4-9M16 3s4 3 4 9-4 9-4 9M15 9l-6 6M9 9l6 6"/>';
const SETTINGS_CARDS = {
    runs: {title: 'What runs', icon: icon_of('runs'), more: KINDS},
    policy: {title: 'When it runs', icon: icon_of('policy'), more: ['docker', 'shell']},
    env: {title: 'Variables', icon: VARIABLES_ICON, more: []},
    address: {title: 'Addresses', icon: icon_of('address'), more: []},
    name: {title: 'Name', icon: icon_of('name'), more: []},
    scale: {title: 'Copies', icon: icon_of('scale'), more: ['docker']},
    keep: {title: 'Storage and secrets', icon: icon_of('keep'), more: []},
    ports: {title: 'Port on another machine', icon: icon_of('ports'), more: []},
};

function icon_of(id)
{
    return SECTIONS.find(v => (v.id === id)).icon;
}

const RESTART_OPTIONS = [{value: 'on_failure', label: 'when it fails'}, {value: 'always', label: 'always'}, {value: 'never', label: 'never'}];

const START_LABELS = {on_demand: 'at the first visit', always: 'with serviceman'};

// How long the bar says that everything is saved
const SAVED_MS = 3000;

const RE_DURATION = /^(\d+(?:\.\d+)?)(ms|s|m|h|d)?$/;

// "10m" -> {n: "10", unit: "m"}. A bare number is seconds, the way the file reads it. An empty
// box takes its unit from the default it stands in for; anything that is not a length of time
// at all comes back null, and keeps a plain box to be typed in.
function duration_parts(text, fallback)
{
    if ((text === '') || (text === undefined) || (text === null)) {
        const found = RE_DURATION.exec(fallback || '');
        return {n: '', unit: (found === null) ? 's' : found[2] || 's'};
    }
    const found = RE_DURATION.exec(String(text).trim());
    return (found === null) ? null : {n: found[1], unit: found[2] || 's'};
}

// ...and in milliseconds, for times to stand in their order; what is no length of time, last
function duration_ms(text)
{
    const parts = duration_parts(text);
    return (parts === null) ? Infinity : Number(parts.n)*{ms: 1, s: 1000, m: 60000, h: 3600000, d: 86400000}[parts.unit];
}

// 0.7 <-> 70: the file keeps a share, the form asks for a percentage. Rounded on the way out,
// because a hundred times a tenth is not always the tenth back again.
function share_percent(text)
{
    const share = Number(text);
    return ((text === '') || (Number.isFinite(share) === false)) ? text : String(Math.round(share*100));
}

function percent_share(text)
{
    const percent = Number(text);
    return ((String(text).trim() === '') || (Number.isFinite(percent) === false)) ? text : String(percent/100);
}

// A length of time as a number and a unit, so nobody has to remember how the file spells one
const duration = {
    template: `
<span class="dur">
    <input v-if="(parts === null)" :value="modelValue" :placeholder="placeholder" spellcheck="false" @input="$emit('update:modelValue', $event.target.value)">
    <template v-else>
        <input v-model.trim="n" :placeholder="fallback.n" class="tiny" spellcheck="false">
        <select v-model="unit">
            <option value="ms">milliseconds</option>
            <option value="s">seconds</option>
            <option value="m">minutes</option>
            <option value="h">hours</option>
            <option value="d">days</option>
        </select>
    </template>
</span>
`,
    props: ['modelValue', 'placeholder'],
    emits: ['update:modelValue'],
    computed: {
        parts: function () {
            return duration_parts(this.modelValue, this.placeholder);
        },
        // An empty box shows the default it stands in for, in grey, and the unit it is written in
        fallback: function () {
            return duration_parts(this.placeholder);
        },
        n: {
            get: function () {
                return (this.parts === null) ? '' : this.parts.n;
            },
            set: function (text) {
                this.write(text, this.unit);
            },
        },
        unit: {
            get: function () {
                return (this.parts === null) ? this.fallback.unit : this.parts.unit;
            },
            set: function (text) {
                this.write(this.n, text);
            },
        },
    },
    methods: {
        write: function (n, unit) {
            this.$emit('update:modelValue', (String(n).trim() === '') ? '' : `${n}${unit}`);
        },
    },
};

// The + of a button that adds a row
const PLUS_ICON = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>';

// What is typed into a field of Settings stays as it is typed: no browser corrects it or fills it in
const AS_TYPED = 'spellcheck="false" autocomplete="off" autocapitalize="none"';

// A service that exists, its Settings: what it is set to stands in fields and choices and is changed
// where it stands. Nothing of it is written before Save, in the bar that comes with the first change.
// A card has in sight what is set; its More shows the rest there is to set. What a field is, its label
// says under the mouse, and Documentation in full.
const SETTINGS = `
<div v-if="(laid.length > 0)" class="svc-set" :style="{'--svc-bar': ((bar_height === 0) ? undefined : (bar_height + 'px'))}">
    <div class="svc-set-cards">
    <div v-for="side of laid" :key="side.key" :class="('svc-set-' + side.key)">
        <template v-for="id of side.cards" :key="id">
        <!-- What the page puts among them: the names that machines' doors answer for it, its
             repository, a new version from a script. "asked" says that the head's menu led to it,
             "tried" that Save was pressed; what it has typed and not saved it tells "take", to be
             saved with the rest -->
        <slot v-if="BESIDE.includes(id)" :name="id" :asked="(led_to === id)" :tried="tried" :take="beside_take"/>
        <section v-else :id="('svc-' + id)" class="card svc-set-card">
            <div class="svc-set-head">
                <b><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true" v-html="SETTINGS_CARDS[id].icon"/>{{ ((id === 'runs') && (m.type === 'files')) ? 'What it serves' : SETTINGS_CARDS[id].title }}</b>
                <span class="svc-set-acts">
                    <button v-if="(id === 'env')" type="button" class="add" title="It is given to the program in its environment, at each start" @click="row_begin(m.env, {name: '', value: ''})">${PLUS_ICON}variable</button>
                    <button v-if="(id === 'address')" type="button" class="add" @click="row_begin(m.hosts, {text: ''})">${PLUS_ICON}address</button>
                    <button v-if="((id === 'keep') && in_container)" type="button" class="add" title="A path in its container that stays when the container is made again: for a newer image, or when what it runs changes. All else it writes goes then" @click="row_begin(m.volumes, {source: '', target: '', readonly: false})">${PLUS_ICON}path</button>
                    <button v-if="((id === 'keep') && (m.type === 'shell'))" type="button" class="add" title="The program reads one with: secrets &lt;name&gt;. They are its own, and never in the config" @click="row_begin(m.secrets, {name: '', value: '', copy_from: '', kept: false, length: 0})">${PLUS_ICON}secret</button>
                    <button v-if="(id === 'ports')" type="button" class="add" title="Its port shows up on that machine, as a socket file or a port of its loopback; the agents carry it" @click="target_begin">${PLUS_ICON}machine</button>
                    <seg-choice v-if="(id === 'scale')" :model-value="scaling_on" :class="{changed: news.max}" :options="[{value: false, label: 'one'}, {value: true, label: 'several'}]" label="Copies" @update:model-value="pool_set"/>
                    <button v-if="SETTINGS_CARDS[id].more.includes(m.type)" type="button" :aria-expanded="String(more[id] === true)" :aria-label="((more[id] ? 'Less of ' : 'More of ') + SETTINGS_CARDS[id].title)" @click="more[id] = (more[id] !== true)">{{ more[id] ? 'Less' : 'More' }}</button>
                </span>
            </div>

            <div v-if="(id === 'runs')" class="svc-set-grid">
                <template v-if="(m.type === 'shell')">
                    <label title="On the machine itself, or in a container of a docker image, where its folder is /app">Runs in</label>
                    <div>
                        <div class="line">
                            <seg-choice :model-value="way_on('image')" :class="{changed: (way_on('image') !== (model.image !== ''))}" :options="[{value: false, label: machine_itself}, {value: true, label: 'Docker'}]" label="Runs in" @update:model-value="way_set('image', $event)"/>
                            <input v-if="way_on('image')" id="set-image" v-model.trim="m.image" :class="{changed: news.image, wrong: problems.image}" placeholder="node:26-alpine" aria-label="The docker image it runs in" ${AS_TYPED}>
                        </div>
                        <p v-if="problems.image" class="bad">{{ problems.image }}</p>
                    </div>
                    <label title="One shell expression, on one line or many: /bin/sh -c runs it as it is written">Command</label>
                    <div>
                        <code-lines :text="cmd.text" :marks="(cmd.text.includes('\\n') ? cmd_diff.marks : [])" label="Command" :placeholder="(m.argv || 'node server.js')" :class="{one: (cmd.text.includes('\\n') === false), changed: news.command, wrong: problems.command}" @update:text="cmd_text"/>
                        <p v-if="problems.command" class="bad">{{ problems.command }}</p>
                    </div>
                    <label for="set-cwd" title="Its working directory">Folder</label>
                    <div>
                        <folder-field id="set-cwd" v-model="m.cwd" :class="{changed: news.cwd}" :base="cwd_base" :where="place_text(cwd_machine)" :none_says="cwd_none" use_row full :placeholder="folder_own" @found="cwd_found = $event"/>
                        <p v-if="(cwd_says !== null)" :class="cwd_says.tone">{{ cwd_says.text }}</p>
                    </div>
                </template>
                <template v-if="((m.type === 'docker') && m.compose)">
                    <label title="Its compose file says what runs, with what, and what it keeps">Runs</label>
                    <input value="docker compose up -d" readonly aria-label="What serviceman runs in its folder">
                    <label for="set-cwd">Folder</label>
                    <input id="set-cwd" :value="m.cwd" readonly>
                </template>
                <template v-if="((m.type === 'docker') && (m.compose === false))">
                    <label for="set-image" title="Or paste a whole docker run line">Image</label>
                    <input id="set-image" v-model.trim="m.image" :class="{changed: news.image}" placeholder="grafana/grafana:latest" ${AS_TYPED} @input="image_input" @change="image_change">
                </template>
                <template v-if="(m.type === 'external')">
                    <label title="serviceman passes every request there, and never starts or stops it">Answers at</label>
                    <div>
                        <div class="line">
                            <seg-choice :model-value="way_on('socket')" :class="{changed: (way_on('socket') !== (model.socket !== ''))}" :options="[{value: false, label: 'an address'}, {value: true, label: 'a socket file'}]" label="Answers at" @update:model-value="way_set('socket', $event)"/>
                            <input v-if="way_on('socket')" id="set-socket" v-model.trim="m.socket" :class="{changed: news.socket, wrong: problems.socket}" placeholder="~/agency.sock" aria-label="The socket file it listens on" ${AS_TYPED}>
                            <input v-else id="set-upstream" v-model.trim="m.upstream" :class="{changed: news.upstream, wrong: problems.upstream}" placeholder="127.0.0.1:7000" aria-label="The address it answers at" ${AS_TYPED}>
                        </div>
                        <p v-if="(problems.socket || problems.upstream)" class="bad">{{ problems.socket || problems.upstream }}</p>
                    </div>
                </template>
                <template v-if="(m.type === 'files')">
                    <label for="set-folder" title="Its files, served as they are: index.html for any page the app asks for that is no file. A folder written here is read from the config's own">Folder</label>
                    <input id="set-folder" v-model.trim="m.folder" :class="{changed: news.folder}" :placeholder="('apps/' + m.name + ', kept by serviceman')" ${AS_TYPED}>
                </template>
                <template v-if="['docker', 'shell'].includes(m.type)">
                    <label for="set-port" :title="((m.type === 'docker') ? 'The port the program listens on inside the container' : 'Only when it serves HTTP. With none, it starts with serviceman and stays up')">Port</label>
                    <div>
                        <div class="line">
                            <input id="set-port" v-model.trim="m.port" :class="{changed: news.port, wrong: problems.port}" :placeholder="((m.type === 'docker') ? '80' : 'none')" class="short" inputmode="numeric" ${AS_TYPED}>
                            <button v-if="((m.type === 'docker') && (detected_port !== null) && (m.port !== String(detected_port)))" type="button" @click="m.port = String(detected_port)">{{ detected_port }}, from the image</button>
                        </div>
                        <p v-if="problems.port" class="bad">{{ problems.port }}</p>
                    </div>
                </template>
                <template v-if="(m.type === 'external')">
                    <label for="set-place" title="Where it runs already. A machine of yours is reached through its link: nothing is opened on it">Machine</label>
                    <div>
                        <select id="set-place" v-model="m.places[0].text" :class="{changed: news.places, wrong: problems.places}">
                            <option value="">this host, where serviceman runs</option>
                            <option v-for="item of places_with(m.places[0], remote_options)" :key="item.value" :value="item.value">{{ item.label }}</option>
                        </select>
                        <p v-if="problems.places" class="bad">{{ problems.places }}</p>
                    </div>
                </template>
                <template v-if="['docker', 'shell'].includes(m.type)">
                    <label title="The first one that is online runs it. A #tag is every machine carrying it">{{ (m.places.length > 1) ? 'Machines' : 'Machine' }}</label>
                    <div>
                        <div v-for="(row, i) of m.places" :key="row.key" class="line">
                            <span v-if="(m.places.length > 1)" class="muted step">{{ (i === 0) ? 'first' : 'then' }}</span>
                            <select v-model="row.text" :class="{changed: news.places, wrong: problems.places}" aria-label="The machine it runs on" @change="image_change">
                                <option v-for="item of places_with(row, places)" :key="item.value" :value="item.value">{{ item.label }}</option>
                            </select>
                            <button v-if="(m.places.length > 1)" type="button" class="x" title="Take this machine away" aria-label="Take this machine away" @click="row_drop(m.places, row)">×</button>
                        </div>
                        <button v-if="((places.length > 1) && (more.runs || (m.places.length > 1)))" type="button" class="add" @click="row_add(m.places, {text: place_free})">${PLUS_ICON}one to fall back on</button>
                        <p v-if="(places.length === 0)" class="bad">No machine yet: add one under Remotes.</p>
                        <p v-else-if="problems.places" class="bad">{{ problems.places }}</p>
                        <p v-if="(move_there !== '')" class="svc-warn">Its files stay on {{ place_text(model.places[0].text) }}. <button type="button" class="link" @click="$emit('move', move_there)">Move it with its files…</button></p>
                    </div>
                </template>

                <template v-if="(['docker', 'shell'].includes(m.type) && is_shown('runs', 'redirect'))">
                    <label for="set-redirect" title="Once it answers, visitors are sent there: for an app whose cookie or OAuth callback belongs to an address of its own">Hands over to</label>
                    <input id="set-redirect" v-model.trim="m.redirect" :class="{changed: news.redirect}" placeholder="none" inputmode="url" ${AS_TYPED}>
                </template>
                <template v-if="(more.runs && (redir !== null) && (redir !== undefined))">
                    <label title="Kept by serviceman for this service, for the rules that accept localhost and nothing else">Callback</label>
                    <snip :text="('http://localhost:' + port + redir + '/')"/>
                </template>
                <template v-if="((m.type === 'docker') && (m.compose === false))">
                    <template v-if="is_shown('runs', 'prepull')">
                        <label>Fetched</label>
                        <seg-choice v-model="m.prepull" :class="{changed: news.prepull}" :options="[{value: true, label: 'before the first visit'}, {value: false, label: 'at the first visit'}]" label="Fetched"/>
                    </template>
                    <template v-if="is_shown('runs', 'network')">
                        <label for="set-network">Network</label>
                        <input id="set-network" v-model.trim="m.network" :class="{changed: news.network}" placeholder="docker's own" ${AS_TYPED}>
                    </template>
                    <template v-if="is_shown('runs', 'init')">
                        <label title="With docker's init as pid 1 a stop takes a moment, not the whole timeout. An image built on s6-overlay must be pid 1 itself">Pid 1</label>
                        <seg-choice v-model="m.init" :class="{changed: news.init}" :options="[{value: true, label: 'docker\\'s init'}, {value: false, label: 'the image itself'}]" label="Pid 1"/>
                    </template>
                </template>
                <template v-if="(m.type === 'shell')">
                    <template v-if="(way_on('image') && is_shown('runs', 'user'))">
                        <label for="set-user" title="The user inside the container">User</label>
                        <input id="set-user" v-model.trim="m.user" :class="{changed: news.user}" placeholder="the image's own" ${AS_TYPED}>
                    </template>
                    <template v-if="(more.runs && (way_on('image') === false))">
                        <label for="set-user" title="The user its machine's agent runs as: a program runs as it">User</label>
                        <input id="set-user" :value="run_user" readonly placeholder="the agent's own">
                    </template>
                    <template v-if="(way_on('image') && is_shown('runs', 'devices'))">
                        <label title="Virtualization, for an emulator in it">Device</label>
                        <div>
                            <label class="check"><input v-model="m.devices" type="checkbox" value="/dev/kvm"> /dev/kvm</label>
                            <p v-if="(kvm_trouble !== '')" class="bad">{{ kvm_trouble }}</p>
                        </div>
                    </template>
                    <template v-if="is_shown('runs', 'install')">
                        <label for="set-install" :title="install_hint">Install</label>
                        <input id="set-install" v-model.trim="m.install" :class="{changed: news.install}" placeholder="none" ${AS_TYPED}>
                    </template>
                    <template v-if="is_shown('runs', 'update')">
                        <label for="set-update" title="Run in the folder once the install line has changed. With none, the install line runs again">Update</label>
                        <input id="set-update" v-model.trim="m.update" :class="{changed: news.update}" placeholder="none" ${AS_TYPED}>
                    </template>
                    <template v-if="is_shown('runs', 'stop')">
                        <label for="set-stop" title="Run before the program is stopped, for any reason">Before stop</label>
                        <input id="set-stop" v-model.trim="m.stop" :class="{changed: news.stop}" placeholder="none" ${AS_TYPED}>
                    </template>
                    <template v-if="is_shown('runs', 'uninstall')">
                        <label for="set-uninstall" title="Run once the service is removed and stopped, for what it made elsewhere: a database, a registration">Uninstall</label>
                        <input id="set-uninstall" v-model.trim="m.uninstall" :class="{changed: news.uninstall}" placeholder="none" ${AS_TYPED}>
                    </template>
                </template>
                <template v-if="(more.runs || kind_changing)">
                    <label for="set-type" title="A new kind keeps the name and the addresses">Kind</label>
                    <select id="set-type" v-model="m.type" :class="{changed: news.type}">
                        <option v-for="item of kind_options" :key="item.value" :value="item.value">{{ item.label }}</option>
                    </select>
                </template>
            </div>

            <div v-if="(id === 'policy')" class="svc-set-grid">
                <label>Starts</label>
                <seg-choice :model-value="starts_now" :class="{changed: (starts_now !== starts_saved)}" :options="start_options" label="Starts" @update:model-value="m.start = $event"/>
                <label>Sleeps after</label>
                <div class="line">
                    <seg-choice :model-value="sleeps_now" :class="{changed: (news.stop_after_idle || news.never_stop)}" :options="sleep_options" label="Sleeps after" @update:model-value="sleep_set"/>
                    <duration v-if="(more.policy && (sleeps_now !== 'never'))" v-model="m.stop_after_idle" :class="{changed: news.stop_after_idle}" :placeholder="given.stop_after_idle"/>
                </div>
                <label>Restarts</label>
                <seg-choice v-model="m.restart" :class="{changed: news.restart}" :options="RESTART_OPTIONS" label="Restarts"/>
                <template v-if="is_shown('policy', 'start_tries')">
                    <label for="set-tries" title="Failed starts in a row before serviceman stops trying">Tries</label>
                    <input id="set-tries" v-model.trim="m.start_tries" :class="{changed: news.start_tries}" :placeholder="given.start_tries" class="short" inputmode="numeric" ${AS_TYPED}>
                </template>
                <template v-if="is_shown('policy', 'start_timeout')">
                    <label>Start timeout</label>
                    <duration v-model="m.start_timeout" :class="{changed: news.start_timeout}" :placeholder="given.start_timeout"/>
                </template>
                <template v-if="is_shown('policy', 'stop_timeout')">
                    <label>Stop timeout</label>
                    <duration v-model="m.stop_timeout" :class="{changed: news.stop_timeout}" :placeholder="stop_timeout_given"/>
                </template>
                <template v-if="(is_shown('policy', 'request_timeout') || is_shown('policy', 'never_request_timeout'))">
                    <label>Request timeout</label>
                    <div class="line">
                        <seg-choice v-model="m.never_request_timeout" :class="{changed: news.never_request_timeout}" :options="[{value: false, label: 'after'}, {value: true, label: 'never'}]" label="Request timeout"/>
                        <duration v-if="(m.never_request_timeout === false)" v-model="m.request_timeout" :class="{changed: news.request_timeout}" :placeholder="given.request_timeout"/>
                    </div>
                </template>
            </div>

            <div v-if="((id === 'env') && ((m.env.length + m.env_kept.length + env_picked.length > 0) || (secrets_trouble !== '')))" class="svc-set-rows" :style="{'--name': (name_width + 'ch')}">
                <!-- Those a call gave it: kept as its secrets are, so by name alone -->
                <div v-for="row of m.env_kept" :key="row.key" class="line pair">
                    <input :value="row.name" class="name-field" readonly :aria-label="(row.name + ', its name')" :title="(row.name + ': kept beside its secrets, not in the config, so its name stays')">
                    <input v-model="row.value" :class="{changed: (row.value !== '')}" :placeholder="env_kept_says(row)" :aria-label="(row.name + ', a new value')" ${AS_TYPED}>
                    <button type="button" class="x" title="Take this variable away" aria-label="Take this variable away" @click="row_drop(m.env_kept, row)">×</button>
                </div>
                <div v-for="row of m.env" :key="row.key" :data-row="row.key" class="line pair">
                    <input v-model.trim="row.name" class="name-field" :class="{changed: is_row_new('env', row), wrong: (env_said(row) !== '')}" placeholder="NAME" aria-label="Its name" ${AS_TYPED}>
                    <input v-model.trim="row.value" :class="{changed: is_row_new('env', row)}" placeholder="value" aria-label="Its value" ${AS_TYPED}>
                    <button type="button" class="x" title="Take this variable away" aria-label="Take this variable away" @click="row_drop(m.env, row)">×</button>
                </div>
                <div v-for="name of env_picked" :key="('data-' + name)" class="line pair">
                    <input :value="name" class="name-field" readonly :aria-label="(name + ', its name')">
                    <input value="from its Data tab" readonly :aria-label="(name + ', where its value comes from')">
                </div>
                <p v-if="problems.env" class="bad">{{ problems.env }}</p>
                <p v-else-if="(secrets_trouble !== '')"><span class="bad">{{ secrets_trouble }}</span> <button type="button" class="link" @click="secrets_read">Try again</button></p>
            </div>

            <div v-if="(id === 'address')" class="svc-set-grid">
                <label title="A hostname, with a path if it shares one: tools.example.com/pdf. *.example.com is every name under it">{{ (m.hosts.length > 1) ? 'Addresses' : 'Address' }}</label>
                <div>
                    <div v-for="row of m.hosts" :key="row.key" :data-row="row.key" class="line">
                        <input v-model.trim="row.text" :class="{changed: is_row_new('hosts', row), wrong: problems.hosts}" placeholder="app.example.com" aria-label="An address it answers at" inputmode="url" ${AS_TYPED}>
                        <button v-if="(m.hosts.length > 1)" type="button" class="x" title="Take this address away" aria-label="Take this address away" @click="row_drop(m.hosts, row)">×</button>
                    </div>
                    <p v-if="problems.hosts" class="bad">{{ problems.hosts }}</p>
                </div>
                <template v-if="prefix_on">
                    <label :title="('Whether ' + prefix_example.asked + ' arrives as ' + prefix_example.seen)">Its path</label>
                    <div>
                        <seg-choice :model-value="m.strip_prefix" :class="{changed: news.strip_prefix}" :options="[{value: true, label: 'taken off'}, {value: false, label: 'left on'}]" label="Its path" @update:model-value="strip_set"/>
                        <p v-if="(m.strip_prefix === false)" class="svc-warn">Most apps answer 404 to {{ prefix_example.asked }}</p>
                    </div>
                </template>
                <label title="Behind a wall every visitor signs in first, at every address it has">Sign-in</label>
                <wall-select v-model="m.auth" :class="{changed: news.auth}" :walls="(walls || [])" :none="((wall_default === '') ? 'none' : ('as every app: behind ' + wall_default))" :self="m.name" @create="$emit('walls')"/>
            </div>

            <div v-if="(id === 'name')" class="svc-set-grid">
                <label for="set-name" :title="name_hint">Name</label>
                <div>
                    <input id="set-name" v-model.trim="m.name" :class="{changed: news.name, wrong: problems.name}" ${AS_TYPED}>
                    <p v-if="problems.name" class="bad">{{ problems.name }}</p>
                </div>
                <label for="set-title" title="Shown on the pages beside its name">Title</label>
                <input id="set-title" v-model.trim="m.title" :class="{changed: news.title}" :placeholder="m.name" spellcheck="false" autocomplete="off">
            </div>

            <div v-if="((id === 'scale') && (scaling_on || more.scale || is_shown('scale', 'concurrency')))" class="svc-set-grid">
                <template v-if="scaling_on">
                    <label>Between</label>
                    <div class="line">
                        <input v-model.trim="m.min" class="tiny" :class="{changed: news.min}" placeholder="0" inputmode="numeric" aria-label="The fewest copies" ${AS_TYPED}>
                        <span class="muted">and</span>
                        <input v-model.trim="m.max" class="tiny" :class="{changed: news.max}" placeholder="1" inputmode="numeric" aria-label="The most copies" ${AS_TYPED}>
                    </div>
                </template>
                <label for="set-concurrency" :title="pool_words">Each takes</label>
                <div class="line">
                    <input id="set-concurrency" v-model.trim="m.concurrency" class="short" :class="{changed: news.concurrency}" placeholder="any" inputmode="numeric" ${AS_TYPED}>
                    <span class="muted">requests at once</span>
                </div>
                <template v-if="(scaling_on && (is_shown('scale', 'warmup_queue') || is_shown('scale', 'warmup_wait')))">
                    <label>Warms up when</label>
                    <div class="line">
                        <input v-model.trim="m.warmup_queue" class="tiny" :class="{changed: news.warmup_queue}" placeholder="1" inputmode="numeric" aria-label="How many wait" ${AS_TYPED}>
                        <span class="muted">wait, or one waits</span>
                        <duration v-model="m.warmup_wait" :class="{changed: news.warmup_wait}" placeholder="2s"/>
                    </div>
                </template>
                <template v-if="(scaling_on && is_shown('scale', 'scale_down_after'))">
                    <label>Shrinks after</label>
                    <duration v-model="m.scale_down_after" :class="{changed: news.scale_down_after}" placeholder="2m"/>
                </template>
                <template v-if="(scaling_on && is_shown('scale', 'autoscale'))">
                    <label title="It grows and shrinks with how busy it is: the work over what the copies take at once, which needs a number under Each takes">Follows the load</label>
                    <seg-choice v-model="m.autoscale" :class="{changed: news.autoscale}" :options="[{value: false, label: 'no'}, {value: true, label: 'yes', disabled: (m.concurrency === ''), title: ((m.concurrency === '') ? 'It needs a number under Each takes' : undefined)}]" label="Follows the load"/>
                    <template v-if="m.autoscale">
                        <label>Another copy</label>
                        <div class="line">
                            <span class="muted">over</span> <input v-model.trim="busy_up_percent" placeholder="70" class="tiny" inputmode="numeric" aria-label="How busy, in percent" ${AS_TYPED}> <span class="muted">% busy for</span> <duration v-model="m.up_for" :class="{changed: news.up_for}" placeholder="10s"/>
                        </div>
                        <label>One fewer</label>
                        <div class="line">
                            <span class="muted">under</span> <input v-model.trim="busy_down_percent" placeholder="20" class="tiny" inputmode="numeric" aria-label="How idle, in percent" ${AS_TYPED}> <span class="muted">% busy for</span> <duration v-model="m.down_for" :class="{changed: news.down_for}" placeholder="2m"/>
                        </div>
                        <label>Then waits</label>
                        <duration v-model="m.cool_down" :class="{changed: news.cool_down}" placeholder="1m"/>
                    </template>
                </template>
            </div>

            <div v-if="((id === 'keep') && ((m.volumes.length + m.secrets.length > 0) || ((m.type === 'shell') && (secrets_trouble !== ''))))" class="svc-set-grid">
                <template v-if="(m.volumes.length > 0)">
                    <label>{{ (m.volumes.length > 1) ? 'Paths' : 'Path' }}</label>
                    <div>
                        <div v-for="row of m.volumes" :key="row.key" :data-row="row.key" class="line">
                            <input v-model.trim="row.target" :class="{changed: is_row_new('volumes', row)}" placeholder="/app/data" aria-label="A path that is kept" ${AS_TYPED}>
                            <span v-if="(row.source !== '')" class="muted">{{ row.source }}{{ (row.readonly ? ' · read only' : '') }}</span>
                            <button type="button" class="x" title="Take this path away" aria-label="Take this path away" @click="row_drop(m.volumes, row)">×</button>
                        </div>
                        <p v-if="(in_container === false)" class="bad">Not kept: a path is kept only in a docker image</p>
                    </div>
                </template>
                <template v-if="((m.type === 'shell') && ((m.secrets.length > 0) || (secrets_trouble !== '')))">
                    <label>{{ (m.secrets.length > 1) ? 'Secrets' : 'Secret' }}</label>
                    <div>
                        <div v-for="row of m.secrets" :key="row.key" :data-row="row.key" class="line pair">
                            <input v-if="row.kept" :value="row.name" class="name-field" readonly :aria-label="(row.name + ', its name')" :title="(row.name + ': its value is kept under this name, so it stays')">
                            <input v-else v-model.trim="row.name" class="name-field" :class="{changed: is_row_new('secrets', row), wrong: (secret_said(row).name !== '')}" placeholder="credentials" aria-label="Its name" ${AS_TYPED}>
                            <input v-if="(row.copy_from === '')" v-model="row.value" :class="{changed: is_row_new('secrets', row), wrong: (secret_said(row).value !== '')}" :placeholder="(row.kept ? env_kept_says(row) : 'value')" aria-label="Its value" ${AS_TYPED}>
                            <select v-if="((library.length > 0) && (row.value === ''))" v-model="row.copy_from" aria-label="Copy it from the library">
                                <option value="">or a copy of…</option>
                                <option v-for="item of library_options" :key="item.value" :value="item.value">{{ item.label }}</option>
                            </select>
                            <button type="button" class="x" title="Take this secret away" aria-label="Take this secret away" @click="row_drop(m.secrets, row)">×</button>
                        </div>
                        <p v-if="problems.secrets" class="bad">{{ problems.secrets }}</p>
                        <p v-else-if="(secrets_trouble !== '')"><span class="bad">{{ secrets_trouble }}</span> <button type="button" class="link" @click="secrets_read">Try again</button></p>
                    </div>
                </template>
            </div>

            <div v-if="((id === 'ports') && (m.brought.targets.length + m.brought.kept.length > 0))" class="svc-set-rows">
                <div v-for="(row, i) of m.brought.targets" :key="row.key" :data-row="row.key" class="svc-set-target">
                    <div class="line">
                        <select v-model="row.remote" :class="{wrong: (brought_says.targets[i].bad && (row.remote === ''))}" aria-label="The machine it is brought to">
                            <option value="">a machine…</option>
                            <option v-for="item of target_options" :key="((item.value === null) ? 'here' : ('remote-' + item.value))" :value="item.value">{{ item.label }}</option>
                        </select>
                        <button type="button" class="x" title="Bring it to this machine no more" aria-label="Bring it to this machine no more" @click="row_drop(m.brought.targets, row)">×</button>
                    </div>
                    <div class="line">
                        <seg-choice v-model="row.kind" :options="[{value: 'socket', label: 'socket file'}, {value: 'port', label: 'port'}]" label="What it is there"/>
                        <input v-if="(row.kind === 'socket')" v-model.trim="row.socket" :class="{wrong: (brought_says.targets[i].bad && (row.remote !== ''))}" :placeholder="brought_says.targets[i].socket" :title="brought_says.targets[i].text" aria-label="The socket file there" ${AS_TYPED}>
                        <input v-else v-model.trim="row.port" class="short" :class="{wrong: (brought_says.targets[i].bad && (row.remote !== ''))}" :placeholder="brought_says.targets[i].port" :title="brought_says.targets[i].text" inputmode="numeric" aria-label="The port there" ${AS_TYPED}>
                    </div>
                    <p v-if="brought_says.targets[i].bad" class="bad">{{ brought_says.targets[i].text }}</p>
                    <p v-if="(brought_says.targets[i].away !== '')" class="svc-warn">{{ brought_says.targets[i].away }}</p>
                </div>
                <div v-if="((m.brought.targets.length > 0) && brought_port_asked)" class="line">
                    <label for="set-brought">Its port</label>
                    <input id="set-brought" v-model.trim="m.brought.port" class="short" :class="{changed: news.brought, wrong: brought_says.port.bad}" :placeholder="brought_says.port.placeholder" inputmode="numeric" ${AS_TYPED}>
                </div>
                <p v-if="((m.brought.targets.length > 0) && brought_says.port.bad)" class="bad">{{ brought_says.port.text }}</p>
                <div v-for="item of m.brought.kept" :key="item.label" class="line">
                    <input :value="item.label" readonly aria-label="A forward written by hand" title="Written by hand: it is changed on Forwards">
                </div>
                <p v-if="brought_sleeps" class="svc-warn">It sleeps when idle, and a connection there does not wake it. <button type="button" class="link" @click="m.start = 'always'">Keep it up</button></p>
            </div>
        </section>
        </template>
        <section v-if="(side.key === 'rest')" id="svc-remove" class="card svc-set-card">
            <div class="svc-set-head">
                <b><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg><span>Remove {{ model.name }}</span></b>
                <span v-if="(removing === false)" class="svc-set-acts"><button type="button" class="danger" :title="remove_says.idle" @click="remove_ask">Remove…</button></span>
            </div>
            <div v-if="removing" class="svc-set-rows">
                <p class="svc-warn">{{ remove_says.asked }}</p>
                <div class="line">
                    <button type="button" class="danger" :disabled="busy" @click="remove">{{ remove_says.yes }}</button>
                    <button type="button" @click="removing = false">Keep it</button>
                </div>
            </div>
        </section>
    </div>
    </div>
    <!-- The bar comes with the first change, over what is under it, and stays at the foot of the window;
         its room at the end of the page is there all along, so that nothing moves as it comes and
         goes. A press on its buttons leaves the cursor in its field: what is said there once the
         field is left would move them from under the press -->
    <div class="svc-set-foot">
    <transition name="svc-bar">
    <div v-if="((foot_changes.length > 0) || (saving !== '') || (note !== '') || (saved_says !== ''))" class="svc-set-bar">
        <div class="svc-foot-says" role="status">
            <p v-if="(foot_changes.length > 0)" class="svc-foot-change"><b>{{ plural(foot_changes.length, '# change', '# changes') }}:</b> <code v-for="item of foot_changes.slice(0, 3)" :key="item">{{ item }}</code><span v-if="(foot_changes.length > 3)">and {{ foot_changes.length - 3 }} more</span></p>
            <p v-if="(saved_says !== '')" class="svc-set-saved"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>{{ saved_says }}</p>
            <p v-if="(foot_says !== '')" :class="(bad ? 'bad' : 'muted')">{{ foot_says }}</p>
            <p v-if="((foot_changes.length > 0) && (save_way.warns !== ''))" class="svc-foot-warn">{{ save_way.warns }}</p>
        </div>
        <div v-if="(foot_changes.length > 0)" class="svc-foot-acts" @mousedown.prevent>
            <button type="button" :disabled="(saving !== '')" @click="cancel">Cancel</button>
            <button v-if="save_way.restart" type="button" :title="save_way.says" :disabled="(saving !== '')" @click="save(false)"><span v-if="(saving === 'later')" class="spin"/>{{ (saving === 'later') ? 'saving…' : 'Save, restart later' }}</button>
            <button v-if="save_way.restart" type="button" class="primary" :disabled="(saving !== '')" @click="save(true)"><span v-if="(saving === 'restart')" class="spin"/>{{ (saving === 'restart') ? 'saving…' : 'Save and restart' }}</button>
            <button v-else type="button" class="primary" :title="save_way.says" :disabled="(saving !== '')" @click="save(false)"><span v-if="(saving === 'later')" class="spin"/>{{ (saving === 'later') ? 'saving…' : 'Save' }}</button>
        </div>
    </div>
    </transition>
    </div>
</div>
<p v-else-if="(creating === false)" class="muted under-reading"><span class="spin"/>reading…</p>
`;

// One service: made in a column of cards, the ones it cannot do without open, the rest closed on
// serviceman's defaults with a line that says so; and looked after, once it exists, on its Settings.
const service_form = {
    template: `
<article id="detail" class="list form svc">
    <!-- What the page holding this puts above the cards -->
    <slot/>
    <!-- A new service in the step frame: one question a screen, or all of them on one page; All
         settings, from Check, is the whole form -->
    <step-frame v-if="(creating && simple)" :title="heading" :steps="steps" :step="step" :mode="mode" :can_next="next_ok.ok" :next_title="next_ok.why" :busy="busy" :create_label="create_label" @step="step_go" @mode="mode = $event" @typed="report('', false)" @cancel="$emit('close')" @create="create">
        <template #what>
            <div class="kind-tiles" role="radiogroup" aria-label="What it runs">
                <button v-for="item of what_items" :key="item.key" type="button" role="radio" class="kind-tile" :class="{on: (item.key === what)}" :title="item.says" :aria-checked="(item.key === what)" @click="what_pick(item.key)">
                    <span class="kt-icon"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true" v-html="item.icon"/></span>
                    <b>{{ item.name }}</b>
                    <span class="muted">{{ item.says }}</span>
                </button>
            </div>
        </template>
        <template #source>
            <div class="sf-fields" :class="{dropping: drop_over}" @dragover.prevent="drop_over = (what === 'app')" @dragleave="drop_over = false" @drop.prevent="app_dropped">
                <div v-if="(what === 'docker')" class="sf-field">
                    <label for="sf-image">Image</label>
                    <input id="sf-image" ref="image" v-model.trim="m.image" class="sf-mono" placeholder="grafana/grafana:latest" spellcheck="false" @input="image_input" @change="image_change">
                    <p v-if="(detected_port !== null)" class="sf-hint ok">✓ It listens on port {{ detected_port }}, as the image says</p>
                </div>
                <div v-else-if="(what === 'app')" class="sf-field">
                    <span class="sf-label">Its folder</span>
                    <div class="line">
                        <button ref="pick" type="button" :class="{wrong: problems.cwd}" @click="$refs.folder.click()">A folder…</button>
                        <button type="button" :class="{wrong: problems.cwd}" @click="$refs.zip.click()">A .zip…</button>
                        <input ref="folder" type="file" webkitdirectory hidden @change="app_picked">
                        <input ref="zip" type="file" accept=".zip,application/zip" hidden @change="app_picked">
                    </div>
                    <p v-if="(app_files !== null)"><code>{{ app_files.label }}</code> <span v-if="(app_files.files > 0)" class="muted">— {{ app_files.files === 1 ? 'one file' : app_files.files + ' files' }}, {{ size_text(app_files.size) }}</span></p>
                    <p v-if="problems.cwd" class="sf-hint bad">{{ problems.cwd }}</p>
                    <p v-else-if="(app_files === null)" class="sf-hint">Picked, or dropped here.</p>
                    <p v-else-if="(app_files.compose !== null)" class="sf-hint">{{ app_steps }}, port {{ app_files.compose_port }} inside, as it publishes it.</p>
                    <p v-else class="sf-hint">{{ app_steps }}, on port {{ app_port }} as <code>PORT</code>.</p>
                </div>
                <div v-else-if="(what === 'program')" class="sf-field">
                    <label for="sf-command">Command</label>
                    <input id="sf-command" ref="command" v-model="m.command" class="sf-mono" placeholder="node server.js" :class="{wrong: problems.command}" spellcheck="false">
                    <p v-if="problems.command" class="sf-hint bad">{{ problems.command }}</p>
                    <p v-else class="sf-hint">It reads <code>PORT</code> for the port inside.</p>
                </div>
                <div v-else-if="(what === 'files')" class="sf-field">
                    <label for="sf-folder">Folder</label>
                    <input id="sf-folder" ref="folder_path" v-model.trim="m.folder" class="sf-mono" placeholder="sites/docs" spellcheck="false">
                    <p class="sf-hint">from the config's folder, or from <code>/</code></p>
                </div>
                <template v-else-if="(what === 'socket')">
                    <div class="sf-field">
                        <label for="sf-socket-place">It is on</label>
                        <select id="sf-socket-place" v-model="m.places[0].text" :class="{wrong: problems.places}" @change="place_change">
                            <option value="">serviceman's own {{ state_folder }}/ folder</option>
                            <option v-for="item of places" :key="item.value" :value="item.value">{{ item.label }}</option>
                        </select>
                    </div>
                    <div class="sf-field">
                        <label for="sf-socket">Socket</label>
                        <input id="sf-socket" v-model.trim="m.socket" class="sf-mono" :placeholder="socket_default" :class="{wrong: problems.socket}" spellcheck="false">
                        <p v-if="problems.socket" class="sf-hint bad">{{ problems.socket }}</p>
                        <p v-else class="sf-hint">serviceman never starts or stops it</p>
                    </div>
                </template>
                <div v-else class="sf-field">
                    <label for="sf-upstream">Answers at</label>
                    <input id="sf-upstream" ref="upstream" v-model.trim="m.upstream" class="sf-mono" placeholder="127.0.0.1:8081" :class="{wrong: problems.upstream}" spellcheck="false">
                    <p v-if="problems.upstream" class="sf-hint bad">{{ problems.upstream }}</p>
                    <p v-else class="sf-hint">host:port</p>
                </div>
                <div :class="(((what === 'docker') || (what === 'program')) ? 'sf-row' : 'sf-fields')">
                    <div class="sf-field">
                        <label for="sf-name">Name</label>
                        <input id="sf-name" ref="short_name" v-model.trim="m.name" class="sf-mono" :placeholder="((easy_name === '') ? 'grafana' : easy_name)" :class="{wrong: problems.name}" spellcheck="false">
                        <p v-if="problems.name" class="sf-hint bad">{{ problems.name }}</p>
                        <p v-else-if="((m.name === '') && (easy_name !== ''))" class="sf-hint">Left empty, it is <code>{{ easy_name }}</code>; its address and folder are named after it.</p>
                        <p v-else class="sf-hint">its address and folder are named after it</p>
                    </div>
                    <div v-if="((what === 'docker') || (what === 'program'))" class="sf-field">
                        <label for="sf-port">Port inside</label>
                        <input id="sf-port" v-model.trim="m.port" :placeholder="((what === 'program') ? String(app_port) : ((detected_port === null) ? '80' : String(detected_port)))" :class="{wrong: problems.port}" spellcheck="false">
                        <p v-if="problems.port" class="sf-hint bad">{{ problems.port }}</p>
                        <p v-else-if="((what === 'docker') && (detected_port !== null) && (m.port === String(detected_port)))" class="sf-hint">read from the image</p>
                    </div>
                </div>
                <p v-if="(what === 'docker')" class="sf-info"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/></svg><span>Or paste a whole <code>docker run …</code> line into Image: its ports, folders and variables are filled from it.</span></p>
            </div>
        </template>
        <template #machine>
            <div class="machine-cards" role="radiogroup" aria-label="The machine it runs on">
                <machine-tile v-for="item of machine_cards" :key="item.value" :item="item" :on="(item.value === m.places[0].text)" :disabled="item.disabled" :title="item.why" @click="machine_pick(item.value)"/>
                <button type="button" class="machine-card mc-add" :class="{alone: (machine_cards.length === 0)}" @click="machine_add">
                    <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>
                    <b>Add a machine</b>
                    <span class="muted">{{ (machine_cards.length === 0) ? 'Its agent is one line to run there; it dials in, and you come back here with it picked' : 'its agent dials in; you come back here with it picked' }}</span>
                </button>
            </div>
            <p v-if="problems.places" class="sf-hint bad">{{ problems.places }}</p>
            <p v-if="(machine_cards.length === 0)" class="sf-info"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/></svg><span>No machine yet. A <b>folder of files</b> or an address that <b>already runs</b> needs none: <button type="button" class="link" @click="step_to('what')">change what it runs</button>.</span></p>
        </template>
        <template #address>
            <div class="sf-fields">
                <div class="sf-field">
                    <label :for="('sf-host-' + m.hosts[0].key)">Address</label>
                    <div v-for="(row, index) of m.hosts" :key="row.key" class="line">
                        <input :id="('sf-host-' + row.key)" v-model.trim="row.text" class="sf-mono" :placeholder="((index === 0) ? (easy_host || 'grafana.example.com') : 'another.example.com')" :aria-label="('Address ' + (index + 1))" :class="{wrong: problems.hosts}" spellcheck="false">
                        <button v-if="(index > 0)" type="button" class="link" @click="m.hosts.splice(index, 1)">Remove</button>
                    </div>
                    <p v-if="problems.hosts" class="sf-hint bad">{{ problems.hosts }}</p>
                    <p v-else-if="((easy_host !== '') && m.hosts.every(v => (v.text === '')))" class="sf-hint">Left empty, it is <code>{{ easy_host }}</code>, from its name.</p>
                </div>
                <button type="button" class="link sf-more" @click="m.hosts.push({key: Math.random(), text: ''})">+ another address</button>
                <h3 class="sf-sub">Who may open it?</h3>
                <div class="kind-tiles two" role="radiogroup" aria-label="Who may open it">
                    <button type="button" role="radio" class="kind-tile" :class="{on: (m.auth === '')}" :aria-checked="(m.auth === '')" @click="m.auth = ''">
                        <span class="kt-icon"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3z"/></svg></span>
                        <b>{{ ((wall_default === '') ? 'Anyone' : 'As every app') }}</b><span class="muted">{{ ((wall_default === '') ? 'no sign-in; anyone who has the address' : ('behind ' + wall_default + ': only who signs in')) }}</span>
                    </button>
                    <button type="button" role="radio" class="kind-tile" :class="{on: (m.auth !== '')}" :aria-checked="(m.auth !== '')" :disabled="(walls_here.length === 0)" @click="signed_in_pick">
                        <span class="kt-icon"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 3l7 3v5c0 4.5-3 8.3-7 10-4-1.7-7-5.5-7-10V6z"/><circle cx="12" cy="10.5" r="2"/><path d="M12 12.5v3.5"/></svg></span>
                        <b>Signed in</b><span class="muted">{{ (walls_here.length === 0) ? 'no wall yet' : ('behind ' + ((m.auth === '') ? walls_here[0].name : m.auth) + ': only who signs in') }}</span>
                    </button>
                </div>
                <wall-select v-if="((m.auth !== '') && (walls_here.length > 1))" v-model="m.auth" :walls="walls_here" none="anyone: no sign-in" :self="m.name" @create="$emit('walls')"/>
                <p v-if="(walls_here.length === 0)" class="sf-hint">A sign-in needs a wall: <button type="button" class="link" @click="$emit('walls')">Authwall</button> sets one up.</p>
            </div>
        </template>
        <template #check>
            <p v-if="refused !== ''" class="sf-failed" role="alert"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 4L2.5 20h19z"/><path d="M12 10v4M12 17h.01"/></svg><span><b>Not created: {{ refused }}</b><span>Nothing was written. Change what it says, and create again.</span></span></p>
            <div class="check-rows">
                <div v-for="row of check_rows" :key="row.key" class="check-row">
                    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true" v-html="row.icon"/>
                    <span class="cr-text"><span :class="{mono: row.mono}">{{ row.text }}</span><span v-if="(row.sub !== '')" class="muted">{{ row.sub }}</span></span>
                    <button type="button" class="link" @click="step_to(row.step)">Change</button>
                </div>
            </div>
            <template v-if="(rest_cards.length > 0)">
                <h3 class="rest-title">The rest at their defaults <span class="muted">· change any, or leave it</span></h3>
                <div class="rest-cards">
                    <div v-for="card of rest_cards" :key="card.id" class="rest-card">
                        <span class="muted"><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true" v-html="card.icon"/>{{ card.title }}</span>
                        <b>{{ card.text }}</b>
                        <button type="button" class="link" @click="rest_change(card.id)">Change</button>
                    </div>
                </div>
            </template>
        </template>
        <template #summary>
            <p v-for="row of check_rows" :key="row.key" class="sum-line"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true" v-html="row.icon"/><span :class="{mono: row.mono}">{{ row.text }}</span></p>
            <p v-for="card of rest_cards" :key="card.id" class="sum-line"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true" v-html="card.icon"/><span>{{ card.text }}</span></p>
        </template>
        <template #json>
            <button type="button" class="link" @click="json_toggle">{{ json_open ? 'Hide' : 'Show' }} serviceman.json</button>
        </template>
        <template #note>
            <span v-if="((problem_count > 0) && tried)" class="bad">{{ problem_count === 1 ? 'One thing to fix' : problem_count + ' things to fix' }}</span>
            <span v-if="(refused === '')" :class="(bad ? 'bad' : 'muted')">{{ note }}</span>
        </template>
    </step-frame>
    <template v-if="(creating && simple === false)">
        <div class="list-head">
            <h1>{{ heading }}</h1>
        </div>
        <p v-if="(source_secret_count > 0)" class="muted">The {{ source_secret_count === 1 ? 'secret' : 'secrets' }} of {{ source.name }} {{ source_secret_count === 1 ? 'stays its own and is not copied' : 'stay its own and are not copied' }} — this copy gets secrets of its own.</p>
        <p v-if="(source_env_names.length > 0)" class="muted">{{ source_env_names.join(', ') }}: kept for {{ source.name }} out of its config, so not copied. Give this copy its own under Environment.</p>
        <div class="kinds">
            <button v-for="type of KINDS" :key="type" type="button" class="kind" :class="{on: (type === model.type)}" @click="model.type = type">
                <span class="name">{{ KIND_NAMES[type] }}</span>
                <span class="muted">{{ KIND_WORDS[type] }}</span>
            </button>
        </div>
    </template>
    ${SETTINGS}
    <div v-if="creating" class="svc-cards">
    <div v-for="section of (simple ? [] : sections)" :key="section.id" class="card svc-sec" :class="{open: section.open, wrong: section.wrong}" :id="('svc-' + section.id)">
        <div class="svc-head">
            <b>{{ section.title }}</b>
            <span v-if="(section.open === false)" class="svc-sum">
                <span v-for="line of section.summary.lines" :key="line">{{ line }}</span>
                <span v-if="(section.summary.warn !== '')" class="svc-warn">{{ section.summary.warn }}</span>
            </span>
            <span class="list-right">
                <button v-if="(section.open === false)" type="button" @click="section_open(section.id)">Change</button>
                <button v-else-if="(section.must === false)" type="button" @click="section_close(section.id)">Use the defaults</button>
            </span>
        </div>
        <div v-if="section.open" class="grid svc-body">
            <template v-if="(section.id === 'name')">
                <label>Name</label>
                <div>
                    <input v-model.trim="m.name" :placeholder="(easy_name === '' ? 'grafana' : easy_name)" :class="{wrong: problems.name}" spellcheck="false">
                    <p v-if="problems.name" class="bad">{{ problems.name }}</p>
                    <p v-else-if="(m.name === '' && easy_name !== '')" class="muted">Left empty, it is named <code>{{ easy_name }}</code> after its image.</p>
                    <p v-else-if="(m.type === 'files')" class="muted">Lowercase letters, digits, <code>-</code> and <code>_</code>. The addresses made of it go with a new name{{ (m.folder === '' || m.folder === null || m.folder === undefined) ? ', and so does its folder in apps/' : '' }}.</p>
                    <p v-else class="muted">Lowercase letters, digits, <code>-</code> and <code>_</code>. It names the container and the folder.</p>
                </div>
                <label>Title</label>
                <div><input v-model.trim="m.title" placeholder="shown on this page — optional" spellcheck="false"></div>
            </template>
            <template v-if="((section.id === 'runs') && (m.type === 'docker') && m.compose)">
                <label>Folder</label>
                <div>
                    <code class="mono">{{ m.cwd }}</code>
                    <p class="muted">Its compose file says what runs, with what, and what it keeps; serviceman runs <code>docker compose up -d</code> and <code>stop</code> there.</p>
                </div>
                <label>Port inside</label>
                <div>
                    <input v-model.trim="m.port" placeholder="80" class="short" :class="{wrong: problems.port}" spellcheck="false">
                    <p v-if="problems.port" class="bad">{{ problems.port }}</p>
                    <p v-else class="muted">Visitors reach the container that publishes it.</p>
                </div>
            </template>
            <template v-if="((section.id === 'runs') && (m.type === 'docker') && (m.compose === false))">
                <label>Image</label>
                <div>
                    <input v-model.trim="m.image" placeholder="grafana/grafana:latest — or paste a whole docker run line" spellcheck="false" @input="image_input" @change="image_change">
                    <label class="check wide"><input type="checkbox" v-model="m.prepull"> fetch it before the first visit, on every machine it may run on</label>
                </div>
                <label>Port inside</label>
                <div>
                    <div class="line">
                        <input v-model.trim="m.port" :placeholder="(detected_port === null ? '80' : String(detected_port))" class="short" :class="{wrong: problems.port}" spellcheck="false">
                        <button v-if="(detected_port !== null && m.port !== String(detected_port))" type="button" class="tab" @click="m.port = String(detected_port)">use {{ detected_port }}, from the image</button>
                    </div>
                    <p v-if="problems.port" class="bad">{{ problems.port }}</p>
                    <p v-else-if="(m.port === '')" class="muted">Left empty, it is {{ detected_port === null ? '80' : detected_port + ', the one the image names' }}.</p>
                    <p v-else class="muted">The port the program listens on inside the container.</p>
                </div>
                <label>Environment</label>
                <div>
                    <div v-for="row of m.env" :key="row.key" class="line pair">
                        <input v-model.trim="row.name" placeholder="NAME" class="name-field" spellcheck="false">
                        <input v-model.trim="row.value" placeholder="value" spellcheck="false">
                        <button type="button" title="Take this variable away" aria-label="Take this variable away" @click="row_drop(m.env, row)">×</button>
                    </div>
                    <button type="button" class="add" @click="row_add(m.env, {name: '', value: ''})"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>variable</button>
                </div>
                <label>Network</label>
                <div><input v-model.trim="m.network" placeholder="a docker network — optional" spellcheck="false"></div>
                <label>Init</label>
                <div>
                    <label class="check wide"><input type="checkbox" v-model="m.init"> docker's init as pid 1, so a stop takes a moment rather than the whole timeout</label>
                    <p class="muted">Off for an image that must be pid 1 itself — one built on s6-overlay.</p>
                </div>
            </template>
            <template v-if="((section.id === 'runs') && (m.type === 'shell'))">
                <label>Command</label>
                <div>
                    <input v-model.trim="m.command" placeholder="node server.js" :class="{wrong: problems.command}" spellcheck="false">
                    <p v-if="problems.command" class="bad">{{ problems.command }}</p>
                    <p v-else class="muted">Run through <code>/bin/sh -c</code>, so pipes and redirections work.</p>
                </div>
                <label>Port</label>
                <div>
                    <input v-model.trim="m.port" placeholder="only when it serves HTTP" class="short" spellcheck="false">
                    <p class="muted">Empty for a program that serves a socket, a tunnel or nothing; it then starts with serviceman and stays up.</p>
                </div>
                <label>Folder</label>
                <div>
                    <folder-field v-model="m.cwd" :base="cwd_base" :where="place_text(cwd_machine)" :none_says="cwd_none" use_row full placeholder="a folder of serviceman's own — optional" aria-label="Folder" @found="cwd_found = $event"/>
                    <p v-if="(cwd_says !== null)" :class="cwd_says.tone">{{ cwd_says.text }}</p>
                </div>
                <label>Image</label>
                <div>
                    <input v-model.trim="m.image" placeholder="node:26-alpine — optional" spellcheck="false">
                    <p class="muted">Where its lines run, with the folder at <code>/app</code>. Empty runs them on the machine itself.</p>
                </div>
                <template v-if="(m.image !== '')">
                    <label>User</label>
                    <div><input v-model.trim="m.user" placeholder="node:node — optional" spellcheck="false"></div>
                    <label>Device</label>
                    <div>
                        <label class="check wide"><input type="checkbox" v-model="m.devices" value="/dev/kvm"> given <code>/dev/kvm</code>, virtualization: for an emulator in it</label>
                        <p v-if="(kvm_trouble !== '')" class="bad">{{ kvm_trouble }}</p>
                    </div>
                </template>
                <label>Install</label>
                <div>
                    <input v-model.trim="m.install" placeholder="git clone https://github.com/you/app . && npm install — optional" spellcheck="false">
                    <p class="muted">{{ install_hint }}</p>
                </div>
                <label>Update</label>
                <div><input v-model.trim="m.update" placeholder="git pull && npm install — optional" spellcheck="false"></div>
                <label>Before stop</label>
                <div><input v-model.trim="m.stop" placeholder="bin/flush — optional" spellcheck="false"></div>
                <label>Uninstall</label>
                <div><input v-model.trim="m.uninstall" placeholder="dropdb my_app — optional" spellcheck="false"></div>
                <label>Environment</label>
                <div>
                    <div v-for="row of m.env" :key="row.key" class="line pair">
                        <input v-model.trim="row.name" placeholder="NAME" class="name-field" spellcheck="false">
                        <input v-model.trim="row.value" placeholder="value" spellcheck="false">
                        <button type="button" title="Take this variable away" aria-label="Take this variable away" @click="row_drop(m.env, row)">×</button>
                    </div>
                    <button type="button" class="add" @click="row_add(m.env, {name: '', value: ''})"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>variable</button>
                </div>
            </template>
            <template v-if="(section.id === 'runs' && m.type === 'external')">
                <label>Socket</label>
                <div>
                    <input v-model.trim="m.socket" placeholder="~/agency.sock" :class="{wrong: problems.socket}" spellcheck="false">
                    <p v-if="problems.socket" class="bad">{{ problems.socket }}</p>
                    <p v-else class="muted">The socket file its app listens on, in place of an address: serviceman passes every request into it. On a machine from <code>/</code> or <code>~/</code>; on serviceman's own side a path in its <code>{{ state_folder }}/</code> too. Left empty, it answers at the address below.</p>
                </div>
                <label v-if="(m.socket === '')">Answers at</label>
                <div v-if="(m.socket === '')">
                    <input v-model.trim="m.upstream" placeholder="127.0.0.1:7000" :class="{wrong: problems.upstream}" spellcheck="false">
                    <p v-if="problems.upstream" class="bad">{{ problems.upstream }}</p>
                    <p v-else-if="(m.places[0].text !== '')" class="muted">An address <b>on {{ m.places[0].text }}</b>, as <code>host:port</code> — <code>127.0.0.1</code> is that machine's own loopback. serviceman passes requests on and never starts or stops it.</p>
                    <p v-else class="muted">Where it already answers, as <code>host:port</code>. serviceman passes requests on and never starts or stops it.</p>
                </div>
            </template>
            <template v-if="(section.id === 'runs' && m.type === 'files')">
                <label>Folder</label>
                <div>
                    <input v-model.trim="m.folder" :placeholder="('apps/' + (m.name || 'its-name') + ', kept by serviceman')" spellcheck="false">
                    <p class="muted">Its files, served as they are: <code>index.html</code> for any page the app asks for that is no file. Left empty, serviceman keeps them itself, where an app sent to it goes; a folder written here is read from the config's own folder.</p>
                </div>
                <template v-if="(m.folder === '')">
                    <label for="svc-github">GitHub</label>
                    <div>
                        <input id="svc-github" v-model.trim="m.github" placeholder="https://github.com/you/games" :class="{wrong: problems.github}" spellcheck="false">
                        <p v-if="problems.github" class="bad">{{ problems.github }}</p>
                        <p v-else class="muted">The public repository its files are taken from, or a folder in it, each time you press <b>Update from GitHub</b> on its page.</p>
                    </div>
                </template>
            </template>
            <template v-if="(section.id === 'where' && m.type === 'external')">
                <label>Remote</label>
                <div>
                    <select v-model="m.places[0].text">
                        <option value="">this host — where serviceman runs</option>
                        <option v-for="item of remote_options" :key="item.value" :value="item.value">{{ item.label }}</option>
                    </select>
                    <p class="muted">Where it already runs. A machine of yours is reached through its link: nothing is opened on it, and a port on its own loopback is enough.</p>
                </div>
            </template>
            <template v-if="(section.id === 'where' && m.type !== 'external')">
                <label>Remotes</label>
                <div>
                    <div v-for="(row, i) of m.places" :key="row.key" class="line">
                        <span class="muted step">{{ i === 0 ? 'first' : 'then' }}</span>
                        <select v-model="row.text" :class="{wrong: problems.places}" @change="image_change">
                            <option v-for="item of places" :key="item.value" :value="item.value">{{ item.label }}</option>
                        </select>
                        <button v-if="(m.places.length > 1)" type="button" title="Take this machine away" aria-label="Take this machine away" @click="row_drop(m.places, row)">×</button>
                    </div>
                    <button v-if="(places.length > 0)" type="button" class="add" @click="row_add(m.places, {text: places[0].value})"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>a machine to fall back on</button>
                    <p v-if="(places.length === 0)" class="bad">No machine yet. It runs where an agent is — add a remote first.</p>
                    <p v-else-if="problems.places" class="bad">{{ problems.places }}</p>
                    <p v-else class="muted">The first one that is online runs it. A <code>#tag</code> is every machine carrying it.</p>
                </div>
            </template>
            <template v-if="(section.id === 'address')">
                <label>Addresses</label>
                <div>
                    <div v-for="row of m.hosts" :key="row.key" class="line">
                        <input v-model.trim="row.text" placeholder="app.example.com or tools.example.com/pdf" :class="{wrong: problems.hosts}" spellcheck="false">
                        <button v-if="(m.hosts.length > 1)" type="button" title="Take this address away" aria-label="Take this address away" @click="row_drop(m.hosts, row)">×</button>
                    </div>
                    <button type="button" class="add" @click="row_add(m.hosts, {text: ''})"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>address</button>
                    <p v-if="problems.hosts" class="bad">{{ problems.hosts }}</p>
                    <p v-else-if="(easy_host !== '' && m.hosts.every(v => v.text === ''))" class="muted">Left empty, it is <code>{{ easy_host }}</code>, after its name.</p>
                    <p v-else-if="(m.type === 'shell')" class="muted">Only a program that listens on a port has one. <code>*.example.com</code> is every name under it.</p>
                    <p v-else class="muted">A hostname, with a path if it shares one: <code>tools.example.com/pdf</code>. <code>*.example.com</code> is every name under it.</p>
                </div>
                <template v-if="prefix_on">
                    <label>The path</label>
                    <div>
                        <label class="check wide"><input type="checkbox" :checked="m.strip_prefix" @change="strip_set($event.target.checked)"> taken off before the request arrives — <code>{{ prefix_example.asked }}</code> arrives as <code>{{ prefix_example.seen }}</code></label>
                        <p v-if="(m.strip_prefix === false)" class="svc-warn">The service sees <code>{{ prefix_example.asked }}</code> as it is. Most apps expect to live at <code>/</code> and answer 404 to that.</p>
                    </div>
                </template>
                <label>Sign-in</label>
                <div>
                    <wall-select v-model="m.auth" :walls="(walls || [])" :none="((wall_default === '') ? 'open: no sign-in' : ('as every app: behind ' + wall_default))" :self="m.name" @create="$emit('walls')"/>
                    <p class="muted">Behind a wall, every visitor signs in first, at every address it has.</p>
                </div>
                <template v-if="((m.type === 'docker') || (m.type === 'shell'))">
                    <label>Hands over to</label>
                    <div>
                        <input v-model.trim="m.redirect" placeholder="http://localhost:8090 — optional" spellcheck="false">
                        <p class="muted">Once it answers, visitors are sent there — for an app whose cookie or OAuth callback belongs to an address of its own.</p>
                    </div>
                </template>
            </template>
            <template v-if="(section.id === 'ports')">
                <label>Its port</label>
                <div>
                    <input v-model.trim="m.brought.port" :placeholder="brought_says.port.placeholder" class="short" :class="{wrong: brought_says.port.bad}" spellcheck="false" aria-label="The port it listens on">
                    <p :class="(brought_says.port.bad ? 'bad' : 'muted')">{{ brought_says.port.text }}</p>
                </div>
                <label>Brought to</label>
                <div>
                    <div v-for="(row, i) of m.brought.targets" :key="row.key" class="svc-fwd">
                        <div class="line">
                            <select v-model="row.remote" :class="{wrong: (brought_says.targets[i].bad && row.remote === '')}" aria-label="The machine it is brought to">
                                <option value="">a machine…</option>
                                <option v-for="item of target_options" :key="(item.value === null ? 'here' : ('remote-' + item.value))" :value="item.value">{{ item.label }}</option>
                            </select>
                            <span class="svc-fwd-kind">
                                <button type="button" class="tab" :class="{on: (row.kind === 'socket')}" @click="row.kind = 'socket'">a socket file</button>
                                <button type="button" class="tab" :class="{on: (row.kind === 'port')}" @click="row.kind = 'port'">a port</button>
                            </span>
                            <input v-if="(row.kind === 'socket')" v-model.trim="row.socket" :placeholder="brought_says.targets[i].socket" :class="{wrong: (brought_says.targets[i].bad && row.remote !== '')}" spellcheck="false" aria-label="The socket file there">
                            <input v-else v-model.trim="row.port" :placeholder="brought_says.targets[i].port" class="short" :class="{wrong: (brought_says.targets[i].bad && row.remote !== '')}" spellcheck="false" aria-label="The port there">
                            <button type="button" title="Bring it to this machine no more" aria-label="Bring it to this machine no more" @click="row_drop(m.brought.targets, row)">×</button>
                        </div>
                        <p :class="(brought_says.targets[i].bad ? 'bad' : 'muted')">{{ brought_says.targets[i].text }}</p>
                        <p v-if="(brought_says.targets[i].away !== '')" class="svc-warn">{{ brought_says.targets[i].away }}</p>
                    </div>
                    <button type="button" class="add" @click="click_another_machine"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>{{ (m.brought.targets.length === 0 ? 'a machine' : 'another machine') }}</button>
                    <p v-for="item of m.brought.kept" :key="item.label" class="muted">Also <code>{{ item.label }}</code>, written by hand: it stays as it is, and is changed on Forwards.</p>
                    <p v-if="(m.brought.targets.length === 0 && m.brought.kept.length === 0)" class="muted">It is reached on its machine alone. On a machine picked here its port shows up as a socket file, or a port on that machine's loopback, the way <code>ssh -L</code> brings one, with no ssh: the agents carry it. This host, where serviceman runs, needs no agent.</p>
                    <p v-if="brought_sleeps" class="svc-warn">It starts at the first request to its address and sleeps when idle, and a connection to its port over there does not wake it: under When it runs, start it with serviceman.</p>
                </div>
            </template>
            <template v-if="(section.id === 'keep')">
                <template v-if="(keeps.folder !== null)">
                    <label>Its files</label>
                    <div><p class="muted">They stay in <code v-if="(keeps.folder.path !== '')">{{ keeps.folder.path }}</code>{{ keeps.folder.words }}<template v-if="(m.image !== '')">, which the program sees as <code>/app</code></template>. {{ keeps.folder.says }}</p></div>
                </template>
                <label v-if="(in_container || (m.volumes.length > 0))">Kept paths</label>
                <div v-if="(in_container || (m.volumes.length > 0))">
                    <div v-for="row of m.volumes" :key="row.key" class="line">
                        <input v-model.trim="row.target" placeholder="/app/data" spellcheck="false">
                        <span v-if="(row.source !== '')" class="muted step">{{ row.source }}{{ (row.readonly ? ' · read only' : '') }}</span>
                        <button type="button" title="Take this path away" aria-label="Take this path away" @click="row_drop(m.volumes, row)">×</button>
                    </div>
                    <button v-if="in_container" type="button" class="add" @click="row_add(m.volumes, {source: '', target: '', readonly: false})"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>path</button>
                    <p v-if="(in_container === false)" class="bad">Not kept: kept paths work only in an image, and this program runs on the machine itself. Take them away here, or name an image under What runs.</p>
                    <p v-else class="muted">A kept path stays{{ (m.type === 'shell') ? ', as its folder does,' : '' }} when its container is made again: when what it runs or keeps changes, and for a newer image. All else it writes goes then; a restart takes nothing away. What is kept stays on its machine, so a service that keeps something runs on one machine.</p>
                </div>
                <template v-if="(m.type === 'shell')">
                    <label>Secrets</label>
                    <div>
                        <div v-for="row of m.secrets" :key="row.key" class="line pair">
                            <input v-model.trim="row.name" placeholder="credentials" class="name-field" :class="{wrong: (secret_said(row).name !== '')}" spellcheck="false">
                            <input v-model="row.value" :placeholder="(row.kept ? row.length + ' characters kept — type to replace' : 'the value the program reads')" :class="{wrong: (secret_said(row).value !== '')}" spellcheck="false">
                            <select v-if="(library.length > 0)" v-model="row.copy_from">
                                <option value="">or copy from…</option>
                                <option v-for="item of library_options" :key="item.value" :value="item.value">{{ item.label }}</option>
                            </select>
                            <button type="button" title="Take this secret away" aria-label="Take this secret away" @click="row_drop(m.secrets, row)">×</button>
                        </div>
                        <button type="button" class="add" @click="row_add(m.secrets, {name: '', value: '', copy_from: '', kept: false, length: 0})"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>secret</button>
                        <p v-if="problems.secrets" class="bad">{{ problems.secrets }}</p>
                        <p v-else-if="(secrets_trouble !== '')"><span class="bad">{{ secrets_trouble }}</span> <button type="button" class="link" @click="secrets_read">Try again</button></p>
                        <p v-else class="muted">The program reads one with <code>secrets &lt;name&gt;</code>. They are this service's own and never in the config.</p>
                    </div>
                </template>
            </template>
            <template v-if="(section.id === 'policy')">
                <label>Start</label>
                <div class="line">
                    <button type="button" class="tab" :class="{on: (m.start === 'on_demand')}" @click="m.start = 'on_demand'">at the first request</button>
                    <button type="button" class="tab" :class="{on: (m.start === 'always')}" @click="m.start = 'always'">with serviceman, and stay up</button>
                </div>
                <template v-if="(m.start !== 'always' && (m.type !== 'shell' || m.port !== ''))">
                    <label>Sleep after</label>
                    <div class="line">
                        <duration v-if="(m.never_stop === false)" v-model="m.stop_after_idle" :placeholder="given.stop_after_idle"/>
                        <span v-else class="muted">it stays up until it is stopped</span>
                        <button v-for="text of IDLE_STEPS" :key="text" type="button" class="tab" :class="{on: (m.never_stop === false && m.stop_after_idle === text)}" @click="idle_set(text)">{{ text }}</button>
                        <button type="button" class="tab" :class="{on: m.never_stop}" @click="m.never_stop = true">never</button>
                    </div>
                </template>
                <label>Restart</label>
                <div>
                    <select v-model="m.restart">
                        <option value="on_failure">when it stops badly</option>
                        <option value="always">whenever it stops</option>
                        <option value="never">never — leave it stopped</option>
                    </select>
                </div>
                <label>Tries</label>
                <div>
                    <input v-model.trim="m.start_tries" :placeholder="given.start_tries" class="short" spellcheck="false">
                    <p class="muted">Failed starts in a row before serviceman stops trying.</p>
                </div>
                <label>Start timeout</label>
                <div><duration v-model="m.start_timeout" :placeholder="given.start_timeout"/></div>
                <label>Stop timeout</label>
                <div><duration v-model="m.stop_timeout" :placeholder="(given.stop_timeout || (m.type === 'shell' && m.image === '' ? '5s' : '10s'))"/></div>
                <label>Request timeout</label>
                <div class="line">
                    <duration v-if="(m.never_request_timeout === false)" v-model="m.request_timeout" :placeholder="given.request_timeout"/>
                    <span v-else class="muted">it waits for as long as the answer takes</span>
                    <button type="button" class="tab" :class="{on: m.never_request_timeout}" @click="m.never_request_timeout = !m.never_request_timeout">wait forever</button>
                </div>
            </template>
            <template v-if="(section.id === 'scale')">
                <label>Copies</label>
                <div>
                    <label class="check"><input type="checkbox" :checked="scaling_on" @change="pool_set($event.target.checked)"> run more than one copy</label>
                    <div v-if="scaling_on" class="line">
                        <span class="muted">between</span>
                        <input v-model.trim="m.min" placeholder="0" class="tiny" spellcheck="false">
                        <span class="muted">and</span>
                        <input v-model.trim="m.max" placeholder="1" class="tiny" spellcheck="false">
                    </div>
                </div>
                <label>Each takes</label>
                <div>
                    <div class="line"><input v-model.trim="m.concurrency" placeholder="unlimited" class="tiny" spellcheck="false"> <span class="muted">requests at once</span></div>
                    <p class="muted">{{ pool_words }}</p>
                </div>
                <template v-if="scaling_on">
                    <label>Warm up when</label>
                    <div class="line">
                        <input v-model.trim="m.warmup_queue" placeholder="1" class="tiny" spellcheck="false"> <span class="muted">wait, or one waits</span>
                        <duration v-model="m.warmup_wait" placeholder="2s"/>
                    </div>
                    <label>Shrink after</label>
                    <div><duration v-model="m.scale_down_after" placeholder="2m"/></div>
                    <label>Follow the load</label>
                    <div>
                        <label class="check wide"><input type="checkbox" v-model="m.autoscale" :disabled="(m.concurrency === '')"> grow and shrink the pool with how busy it is</label>
                        <p v-if="(m.concurrency === '')" class="muted">Needs a number above: busy is the work over what the copies take at once.</p>
                    </div>
                    <template v-if="m.autoscale">
                        <label>Another copy</label>
                        <div class="line">
                            <span class="muted">over</span> <input v-model.trim="busy_up_percent" placeholder="70" class="tiny" spellcheck="false"> <span class="muted">% busy for</span> <duration v-model="m.up_for" placeholder="10s"/>
                        </div>
                        <label>One fewer</label>
                        <div class="line">
                            <span class="muted">under</span> <input v-model.trim="busy_down_percent" placeholder="20" class="tiny" spellcheck="false"> <span class="muted">% busy for</span> <duration v-model="m.down_for" placeholder="2m"/>
                        </div>
                        <label>Then wait</label>
                        <div><duration v-model="m.cool_down" placeholder="1m"/></div>
                    </template>
                </template>
            </template>
        </div>
    </div>
    </div>
    <copy-progress v-if="(creating && (files_copy !== null))" :copy="files_copy"/>
    <div v-if="(creating && (simple === false))" class="svc-create">
        <button type="button" class="primary" :disabled="busy" @click="create"><span v-if="busy" class="spin"/>{{ busy ? 'creating…' : 'Create service' }}</button>
        <button type="button" @click="$emit('close')">Cancel</button>
        <span v-if="(problem_count > 0)" class="bad">{{ problem_count === 1 ? 'One thing to fix' : problem_count + ' things to fix' }}</span>
        <span :class="(bad ? 'bad' : 'muted')">{{ note }}</span>
    </div>
    <div v-if="(creating && ((simple === false) || json_open))" ref="json" class="svc-json" :class="{framed: simple}">
        <button v-if="(simple === false)" type="button" class="link" @click="json_toggle">{{ json_open ? 'Hide' : 'Show' }} what Create writes to serviceman.json</button>
        <pre v-if="json_open" class="tail">{{ config_text }}</pre>
    </div>
</article>
`,
    components: {'code-lines': code_lines, 'copy-progress': copy_progress, duration, 'folder-field': folder_field, 'machine-tile': machine_tile, 'seg-choice': seg_choice, snip: snippet, 'step-frame': step_frame, 'wall-select': wall_select},
    // folder: the one serviceman keeps its own things in, as its owner sees it (data); walls:
    // walls_of(state), for the Sign-in list; wall_every: the one in front of every app, '' for none
    // tied: the config file's forwards that are part of the service, as the file has them;
    // forward_labels: the label of every forward of the config, for a new one's to be its own
    // defaults: the config's own, the policy of a service where it says nothing itself
    // restore: what a new service's form held when Add a machine left it, {model, what, step,
    // mode, app_files}, taken up again with the machine made
    // counts: how many services each machine runs, by its name
    // start: what Settings opens at, when the service's head led there: 'name' for Rename, 'github'
    // or 'remove'; start_taken says that it did, so that it goes there once
    // stands: how a service that exists stands now, for what a Save does to it: up,
    // stopped, asleep, failed, away (its machine) or served (nothing serviceman starts); '' when
    // nobody says
    // runs_in: the folder a program that exists runs in, as the status names it, null for none
    props: ['remotes', 'names', 'walls', 'wall_every', 'original', 'source', 'remote', 'control', 'port', 'redir', 'ports_taken', 'folder', 'tied', 'forward_labels', 'defaults', 'restore', 'counts', 'start', 'stands', 'runs_in'],
    emits: ['close', 'databases', 'machine', 'move', 'renaming', 'restart', 'saved', 'start_taken', 'walls'],
    data: function () {
        const source = (this.source === undefined) ? null : this.source;
        // A clone brings no forward over: its own would listen where the original's do
        const model = (this.original === null) ? form_from_service(source, this.defaults) : model_from(this.original, this.defaults, this.tied);
        // A clone is a new service with the settings carried over; the name and the address must be its own
        if ((this.original === null) && (source !== null)) {
            model.name = name_free(source.name, this.names || []);
            model.hosts = [{key: Math.random(), text: ''}];
        }
        const restore = ((this.restore === undefined) || (this.restore === null)) ? null : this.restore;
        if (restore !== null) {
            Object.assign(model, restore.model);
        }
        // A new one is asked its address in a row of its own, filled from its name when left empty
        if ((this.original === null) && (model.hosts.length === 0)) {
            model.hosts.push({key: Math.random(), text: ''});
        }
        return {
            // The tile picked on the first step, step by step or on one page, the step open,
            // and how the form is shown
            what: (restore === null) ? 'docker' : restore.what,
            step: (restore === null) ? 0 : restore.step,
            mode: (restore === null) ? 'steps' : restore.mode,
            // The machine this form picked by itself for a new service, so a change of kind can
            // take it back again
            place_given: null,
            // A new service starts as the short form; a clone carries settings worth seeing
            simple: (this.original === null) && (source === null),
            IDLE_STEPS,
            KINDS,
            KIND_NAMES,
            KIND_WORDS,
            RESTART_OPTIONS,
            SETTINGS_CARDS,
            SHORT_KINDS,
            SHORT_NAMES,
            SHORT_WORDS,
            model,
            // What the fields of a service that exists hold: the saved one until something is typed
            draft: (this.original === null) ? null : model_copy(model),
            // What is at a program's folder, once its field has looked
            cwd_found: null,
            BESIDE,
            // The card of the page's own that the head's menu led to, 'github' or ''; what is typed in
            // one and not saved, {changes, problem, save(name), cancel}, or null (service_github_card)
            led_to: '',
            beside: null,
            // Where each card of Settings stands (service_cards_laid), none until what is kept for it
            // is known too; the cards whose More is pressed, by id
            laid: [],
            more: {},
            // A docker image and a socket file, each a way beside another one: whether it is pressed,
            // by its field, once it was; what its field had when the other way was pressed
            ways: {},
            aside: {},
            // A program's command as Settings edits it, {text} (service_command_lines, its lines joined
            // by \n); null for what has none
            cmd: ((this.original === null) || (model.type !== 'shell')) ? null : cmd_from(model.command),
            // Which Save is under way, 'later' or 'restart'; what is said once one has landed
            saving: '',
            saved_says: '',
            // How high the bar has stood, in pixels, 0 until it was there: what is gone to stops above it,
            // and the page keeps its room
            bar_height: 0,
            // The optional cards opened while making one
            opened: {},
            // Whether the path checkbox was touched: until it is, an address with a path takes
            // the path off, because that is what almost every app expects
            strip_touched: false,
            json_open: false,
            // The library on the rail, to copy a value from without ever seeing it here
            library: [],
            // Why the secrets it has, and the library, could not be read, or ''
            secrets_trouble: '',
            // A save that landed while a secret of it did not: the fields are then older than
            // what serviceman has; the name it was saved under, '' for none
            half: '',
            detected_port: null,
            // What serviceman said when it refused Create; nothing was written
            refused: '',
            // The app, a folder or a zip of this computer, read here and sent to its machine
            // as its files on Create (app_entries_read), and the name it gives the app
            app_files: (restore === null) ? null : restore.app_files,
            // The app's files on their way to its machine, as every copy is shown
            files_copy: null,
            drop_over: false,
            // The ports its machine listens on now, so the one an app is given is free there
            ports_busy: [],
            note: '',
            bad: false,
            busy: false,
            source_secret_count: 0,
            // The variables kept for the one copied, by name
            source_env_names: [],
            // Set by the first Save. Until then the form says nothing about what is merely empty.
            tried: false,
            removing: false,
        };
    },
    computed: {
        creating: function () {
            return this.original === null;
        },
        kind_options: function () {
            return KINDS.map(v => ({value: v, label: KIND_NAMES[v]}));
        },
        remote_options: function () {
            return this.remotes.map(v => ({value: v.name, label: this.remote_text(v)}));
        },
        // The machines a program's port may be brought to: this host, where serviceman runs (null,
        // `to.here`), and any machine, its own too, to its own loopback
        target_options: function () {
            const machine = machine_of(this.m);
            const machines = this.remotes.map(v => ({value: v.name, label: (v.name === machine) ? `${this.remote_text(v)} — where it runs` : this.remote_text(v)}));
            return [{value: null, label: 'this host — where serviceman runs'}].concat(machines);
        },
        // Whether the machines a program's port is brought to are to be written with it: while it is
        // made, their card is open; later they are changed, or where they are brought from is
        brought_open: function () {
            if (this.m.type !== 'shell') {
                return false;
            }
            if (this.creating) {
                return (this.opened.ports === true);
            }
            return this.news.brought || ((this.m.brought.targets.length > 0) && (brought_place(this.m) !== brought_place(this.model)));
        },
        // Whether the port that is brought over is asked for: it is its own under What runs, unless
        // there is none there, or the config brings another one
        brought_port_asked: function () {
            return (this.m.port === '') || (this.model.brought.port !== '');
        },
        // The variables that the databases and folders picked on its Data tab fill, by name
        env_picked: function () {
            const {databases = [], folders = []} = this.original || {};
            return databases.map(v => v.env || 'DATABASE_URL').concat(folders.map(v => v.env || 'FILES_DIR'));
        },
        // How wide the names of its variables stand, in characters: as the longest, within reason
        name_width: function () {
            const lengths = this.m.env.concat(this.m.env_kept).map(v => v.name.length);
            return clamp(20, 36, Math.max(...lengths, ...this.env_picked.map(v => v.length))) + 3;
        },
        brought_says: function () {
            return brought_said(this.m.brought, this.program_of(this.m));
        },
        // Whether it runs in a container, where a path can be kept: an image, or a program in one
        in_container: function () {
            return (this.m.type === 'docker') || (this.m.image !== '');
        },
        // Why the machine picked would not give it the device it is to have, '' for nothing
        kvm_trouble: function () {
            return this.kvm_trouble_of(this.m);
        },
        // Where its files are, for the card Storage and secrets
        keeps: function () {
            return this.keeps_of(this.m);
        },
        // The folder a program that names none is in, as its empty field says it
        folder_own: function () {
            const {path, words} = this.keeps.folder;
            return `${path}${words}`;
        },
        // A program that sleeps when idle, its port brought over: a connection there wakes nothing
        brought_sleeps: function () {
            return (this.m.brought.targets.length > 0) && (this.m.port !== '') && (this.m.start !== 'always');
        },
        // The forwards a removal takes along, said before it, as a clause
        forwards_gone: function () {
            const count = this.model.brought.targets.length + this.model.brought.kept.length;
            if (count === 0) {
                return '';
            }
            return (count === 1) ? ', with the forward that brings its port over' : `, with the ${count} forwards that bring its port over`;
        },
        // Whether its program runs in a folder serviceman made for its install line: emptied before
        // that line runs again (program_install), deleted when the service is removed
        // (service_uninstall)
        folder_made: function () {
            return (this.model.type === 'shell') && (this.model.install !== '') && (this.model.cwd === '');
        },
        // What an empty box of the policy stands for, in grey: the config's default, or
        // serviceman's own. A time that is never by default shows serviceman's own, which is what
        // the box saves while it is empty.
        given: function () {
            const out = policy_from_defaults(this.defaults);
            for (const key of ['stop_after_idle', 'request_timeout']) {
                out[key] = (out[key] === false) ? POLICY_DEFAULTS[key] : out[key];
            }
            return out;
        },
        // The machine that folder is on, for the words about it: by its name when it is one
        folder_place: function () {
            const places = this.model.places.filter(v => v.text !== '');
            return ((places.length === 1) && (places[0].text.startsWith('#') === false)) ? this.place_text(places[0].text) : 'the machine it runs on';
        },
        // The machine it runs on while that one is away, by its title, else null: until it is
        // back nothing can be stopped or deleted there
        place_away: function () {
            const places = this.model.places.filter(v => v.text !== '');
            const found = (places.length === 1) ? this.remotes.find(v => v.name === places[0].text) : undefined;
            return ((found === undefined) || (found.phase === 'online')) ? null : (found.title || found.name);
        },
        // Remove's words before it is pressed and as it asks, and its button's: a program stops,
        // what else runs is left running
        remove_says: function () {
            const name = this.model.name;
            const gone = this.forwards_gone;
            if (this.model.type !== 'shell') {
                return {idle: `Takes it out of serviceman${gone}; anything running keeps running.`, asked: `Forget ${name}${gone}? Anything running keeps running; nothing will start it again.`, yes: 'Forget it'};
            }
            if (this.place_away !== null) {
                const left = `${this.place_away} is offline: nothing is stopped or deleted there.`;
                const more = this.folder_made ? 'stop it and delete its folder' : 'stop it';
                return {idle: `Takes it out of serviceman${gone}. ${left}`, asked: `Forget ${name}${gone}? ${left} To ${more} too, wait until ${this.place_away} is back.`, yes: 'Forget it'};
            }
            const line = (this.model.uninstall === '') ? '' : ', its uninstall line runs';
            if (this.folder_made === false) {
                const stays = (this.model.cwd === '') ? '' : ` Its folder, ${this.model.cwd}, stays.`;
                return {idle: `Takes it out of serviceman${gone} and stops it.${stays}`, asked: `Forget ${name}${gone}? It stops${line}, and nothing will start it again.${stays}`, yes: 'Forget it'};
            }
            const stores = this.model.volumes.some(v => (v.source === '') && (v.target !== '')) ? ` What it stores, data/${name}, stays.` : '';
            return {
                idle: `Takes it out of serviceman${gone}, stops it and deletes its folder on ${this.folder_place}.`,
                asked: `Delete ${name}${gone}? It stops${line}, and its folder on ${this.folder_place} is deleted with everything in it.${stores}`,
                yes: 'Delete it',
            };
        },
        // What Install's hint says: a folder somebody named is never emptied
        install_hint: function () {
            return (this.m.cwd === '') ? 'Runs once, in an empty folder, before the first start. When you change it, the folder is emptied and it runs again; with an update line, that one runs and nothing is emptied.' : 'Run once in the folder, before the first start.';
        },
        library_options: function () {
            return this.library.map(v => ({value: v, label: v}));
        },
        // The model the fields are bound to: what is typed over the saved one, or the new service
        m: function () {
            return (this.draft === null) ? this.model : this.draft;
        },
        what_items: function () {
            return WHAT.map(v => Object.assign({}, v, {icon: (v.like === null) ? v.icon : service_kind(v.like).icon}));
        },
        what_item: function () {
            return this.what_items.find(v => v.key === this.what);
        },
        // The steps of what was picked: what it is, where it comes from, the machine it runs on
        // for what runs on one, its address, then Check; each with its answer so far
        steps: function () {
            const now = this.model_now();
            const source = SOURCE_STEP[this.what] || SOURCE_STEP.docker;
            const out = [{key: 'what', name: 'What', question: 'What will it run?', says: 'Pick one; the next steps ask only what it needs.', answer: this.what_item.name}];
            out.push({key: 'source', name: source.name, question: source.question, says: source.says, answer: this.source_answer(now)});
            if (['docker', 'app', 'program'].includes(this.what)) {
                const says = (this.machine_cards.length === 0) ? NO_MACHINE_SAYS[this.what] : 'A machine whose agent is online; the free memory is now.';
                out.push({key: 'machine', name: 'Remote', question: 'Where will it run?', says, answer: (now.places[0].text === '') ? '' : now.places[0].text});
            }
            const host = now.hosts.find(v => v.text !== '');
            out.push({key: 'address', name: 'Address', question: 'Where will people open it?', says: 'A name a request arrives on; serviceman routes it to this service.', answer: (host === undefined) ? '' : host.text});
            out.push({key: 'check', name: 'Check', question: 'Check, then create', says: 'What Create writes, one row an answer.', answer: ''});
            return out;
        },
        // Whether the step open has what it needs to go on, and why not
        next_ok: function () {
            const key = this.steps[Math.min(this.step, this.steps.length - 1)].key;
            const problems = this.problems;
            const bad = (STEP_PROBLEMS[key] || []).find(v => problems[v] !== undefined);
            if (bad !== undefined) {
                return {ok: false, why: problems[bad]};
            }
            const now = this.model_now();
            const missing = {
                source: {docker: (now.image === '') ? 'Which image, first' : '', app: (this.app_files === null) ? 'Pick the app first' : '', program: ((now.command === '') && (now.argv === '')) ? 'The line that runs it, first' : '', files: (now.folder === '') ? 'Which folder, first' : '', socket: '', external: (now.upstream === '') ? 'Where it answers, first' : ''}[this.what],
                machine: (now.places[0].text === '') ? 'Pick a machine first' : '',
            }[key] || '';
            if ((missing === '') && (key === 'source') && (now.name === '')) {
                return {ok: false, why: 'A name first'};
            }
            return {ok: (missing === ''), why: missing};
        },
        // A card for each machine, and for each tag, any machine with it: online or since when
        // it is away, its system and its free memory
        machine_cards: function () {
            const counts = this.counts || {};
            const out = this.remotes.map(v => Object.assign(machine_card(v, v.kind, counts[v.name] || 0), {disabled: false, why: ''}));
            for (const item of this.places.filter(v => v.value.startsWith('#'))) {
                const one = (this.what === 'app');
                out.push({value: item.value, title: item.value, icon: TAG_ICON, dot: '', away: false, lines: ['any machine with the tag'], meter: null, disabled: one, why: one ? 'An app folder is on one machine: pick that one' : ''});
            }
            return out;
        },
        // The wall it stands behind with none of its own: the one in front of every app, for what
        // serviceman takes for one (service_is_app): a folder of files, a program on a socket, an app
        // folder run by its bin/run; '' for none. The wall itself is behind nothing
        wall_default: function () {
            const {name, type, command, cwd, socket} = this.model_now();
            const is_folder = (type === 'shell') && (command === 'bin/run') && ((this.what === 'app') || cwd.startsWith('/'));
            const is_app = is_folder || (type === 'files') || ((type === 'external') && (socket !== ''));
            return (is_app && (name !== this.wall_every)) ? (this.wall_every || '') : '';
        },
        walls_here: function () {
            return ((this.walls === undefined) || (this.walls === null)) ? [] : this.walls;
        },
        // What Create makes, a row each, every one with the step that changes it
        check_rows: function () {
            const now = this.model_now();
            const answer = this.source_answer(now);
            const out = [{key: 'source', step: 'source', icon: this.what_item.icon, text: (answer === '') ? this.what_item.name : answer, mono: (answer !== ''), sub: this.source_sub(now)}];
            if (this.steps.some(v => v.key === 'machine')) {
                const place = now.places[0].text;
                const card = this.machine_cards.find(v => v.value === place);
                const room = ((card === undefined) || (card.meter === null)) ? '' : card.lines[card.lines.length - 1];
                out.push({key: 'machine', step: 'machine', icon: (card === undefined) ? MACHINE_ICON : card.icon, text: (place === '') ? 'No machine yet' : `Runs on ${place}${((card === undefined) || (card.dot !== 'off')) ? '' : ' (offline)'}`, mono: false, sub: room});
            }
            const hosts = now.hosts.map(v => v.text).filter(v => v !== '');
            out.push({key: 'address', step: 'address', icon: GLOBE_ICON, text: (hosts.length === 0) ? 'No address yet' : hosts.join(', '), mono: (hosts.length > 0), sub: ''});
            const wall = now.auth || this.wall_default;
            out.push({key: 'who', step: 'address', icon: SHIELD_ICON, text: (wall === '') ? 'Anyone' : 'Signed in only', mono: false, sub: (wall === '') ? 'no sign-in' : `behind ${wall}`});
            return out;
        },
        // What a new one has at serviceman's defaults, each a card that opens its part of the
        // whole form: its data, when it runs, its copies, for the kinds that have them
        rest_cards: function () {
            const now = this.model_now();
            const cards = [{id: 'keep', title: 'Its data'}, {id: 'policy', title: 'When it runs'}, {id: 'scale', title: 'Copies'}];
            return cards.filter(v => SECTIONS.find(vv => vv.id === v.id).kinds.includes(now.type) && ((now.compose === false) || (COMPOSE_OWNS.includes(v.id) === false))).map(v => Object.assign({}, v, {icon: REST_ICONS[v.id], text: this.summary_of(v.id, now).lines[0]}));
        },
        // Create, or Create again once serviceman refused it
        create_label: function () {
            return (this.refused === '') ? 'Create service' : 'Create again';
        },
        heading: function () {
            if ((this.source !== undefined) && (this.source !== null)) {
                return `Clone of ${this.source.title || this.source.name}`;
            }
            return 'New service';
        },
        sections: function () {
            const out = [];
            for (const item of SECTIONS) {
                if ((item.kinds.includes(this.m.type) === false) || (this.m.compose && COMPOSE_OWNS.includes(item.id))) {
                    continue;
                }
                const open = item.must || (this.opened[item.id] === true);
                const wrong = (SECTION_PROBLEMS[item.id] || []).some(v => this.problems[v] !== undefined);
                // A folder of files has nothing that runs: its card says what it serves
                const title = ((item.id === 'runs') && (this.m.type === 'files')) ? 'What it serves' : item.title;
                out.push({id: item.id, title, must: item.must, open, wrong, summary: this.summary_of(item.id, this.m)});
            }
            return out;
        },
        // The fields that differ from what is saved, each by its name in the model: {port: true}
        news: function () {
            const out = {};
            for (const name of Object.keys(this.model)) {
                out[name] = (this.draft !== null) && (field_text(this.draft, name) !== field_text(this.model, name));
            }
            return out;
        },
        // The parts of it that differ from what is saved
        changed_ids: function () {
            if ((this.creating === true) || (this.draft === null)) {
                return [];
            }
            const {news} = this;
            return Object.keys(SECTION_FIELDS).filter(v => SECTION_FIELDS[v].some(vv => news[vv]));
        },
        // What Save does to it, by how it stands: a line, for the button that does it; whether that is
        // to be read before it is pressed, since the save itself stops what runs; what it takes away
        // ('' for nothing); and whether a restart is offered with the save. Save starts nothing stopped
        // and restarts nothing running. What runs, where it runs and what it keeps are taken at its next
        // start; its name, its addresses, its port elsewhere, its policy and its copies at once, a new
        // name by stopping it and starting it again under that name.
        save_way: function () {
            const name = this.model.name;
            const ids = this.changed_ids;
            const stands = ((typeof this.stands === 'string') && (this.stands !== '')) ? this.stands : 'unknown';
            const kept = (ids.includes('where') && ((this.model.volumes.length > 0) || this.folder_made)) ? `; what it kept stays on ${this.place_text(this.model.places[0].text)}` : '';
            // A new name: the old one stops, and the new one starts as its policy says
            if ((this.draft !== null) && (this.draft.name !== this.model.name)) {
                const to = this.draft.name;
                const sleeps = (this.model.start !== 'always');
                const again = {
                    up: sleeps ? `${name} stops; the next visit starts it as ${to}` : `${name} stops, and starts again as ${to}`,
                    stopped: `${name} is stopped: it stays stopped, as ${to}`,
                    asleep: `${name} is asleep: the next visit starts it as ${to}`,
                }[stands];
                const warns = this.folder_made ? `It installs itself again under that name: what it wrote in its folder on ${this.folder_place} stays there, under the old one.` : '';
                return {says: `${(again === undefined) ? `${name} is ${to} from now on` : again}.`, stops: (stands === 'up'), warns, restart: false};
            }
            const later = ids.some(v => ['runs', 'where', 'keep'].includes(v)) || this.kind_changing;
            if ((later === false) || (stands === 'served')) {
                return {says: (stands === 'up') ? `${name} takes it at once, and keeps running.` : `${name} takes it at once.`, stops: false, warns: '', restart: false};
            }
            const warns = this.install_empties ? `At that start its folder on ${this.folder_place} is emptied: everything in it goes.` : '';
            const where = ids.includes('where') ? ` on ${this.place_text(this.draft.places[0].text)}` : '';

            // On a machine it may run on no more, it is stopped by the save itself (app_apply_config)
            if ((stands === 'up') && this.machine_left) {
                const sleeps = (this.draft.start !== 'always');
                return {says: `${name} stops on ${this.place_text(this.model.places[0].text)}, and ${sleeps ? 'the next visit starts it' : 'starts again'}${where}${kept}.`, stops: true, warns, restart: sleeps && (this.kind_changing === false)};
            }
            if (stands === 'up') {
                const old = ids.includes('where') ? `on ${this.place_text(this.model.places[0].text)}` : (((this.model.type === 'shell') && ids.includes('runs')) ? 'the old command' : 'as it was');
                return {says: `${name} runs ${old} until it restarts${where.replace(/^ on/, ', then on')}${kept}.`, stops: false, warns, restart: (this.kind_changing === false)};
            }
            const says = {
                stopped: `${name} is stopped: it stays stopped, and runs this${where} at its next Start${kept}.`,
                asleep: `${name} is asleep: the next visit starts it with this${where}${kept}.`,
                failed: `${name} failed: it runs this${where} at its next start${kept}.`,
                away: `Its machine is away: ${name} runs this${where} at its next start${kept}.`,
            }[stands];
            return {says: (says === undefined) ? `${name} runs this${where} at its next start${kept}.` : says, stops: false, warns, restart: false};
        },
        // Whether the change takes it off the first machine it was to run on: a name neither in its
        // new list nor there by a tag, which the form cannot tell
        machine_left: function () {
            const from = this.model.places[0].text;
            if ((this.draft === null) || (from === '') || from.startsWith('#')) {
                return false;
            }
            return this.draft.places.every(v => (v.text !== from) && (v.text.startsWith('#') === false));
        },
        // The machine picked in the place of the one it is on, where Move takes it with its files; ''
        // for a list, a tag, and one that is on no machine by itself
        move_there: function () {
            const is_moved = (this.creating === false) && this.machine_left && (this.model.places.length === 1) && (this.draft.places.length === 1);
            return (is_moved && ['docker', 'shell'].includes(this.model.type)) ? this.draft.places[0].text : '';
        },
        // Whether the change has the folder serviceman made emptied at the next start:
        // another install line, with no update line to run in its place
        install_empties: function () {
            const draft = this.draft;
            return this.folder_made && (draft !== null) && (draft.cwd === '') && (draft.install !== '') && (draft.install !== this.model.install) && (draft.update === '');
        },
        // The first thing to be put right before these changes are saved, once Save was pressed, or ''
        foot_problem: function () {
            if (this.tried === false) {
                return '';
            }
            const [first] = this.problems_here();
            return (first === undefined) ? ((this.beside === null) ? '' : this.beside.problem) : this.problems[first];
        },
        // Under the changes: what went wrong, or that the save itself stops what runs; '' for nothing
        foot_says: function () {
            const stops = (this.foot_changes.length > 0) && this.save_way.stops;
            return this.note || (stops ? this.save_way.says : '');
        },
        // What is changed and not saved yet, a change each, what stands beside these cards with it
        foot_changes: function () {
            return this.own_changes.concat((this.beside === null) ? [] : this.beside.changes);
        },
        // ...in the service itself (service_changes_said)
        own_changes: function () {
            if (this.draft === null) {
                return [];
            }
            const commands = this.cmd_diff.changes.map(v => v.text);

            // Written again another way, it changed nothing that shows: say it all the same
            if ((commands.length === 0) && this.news.command) {
                commands.push('the command, written anew');
            }
            return service_changes_said(this.model, this.draft, {kind: v => KIND_NAMES[v].toLowerCase(), place: v => this.place_text(v), policy: v => this.policy_said(v), commands});
        },
        // How long it is given to stop when nothing says so
        stop_timeout_given: function () {
            return this.given.stop_timeout || (((this.m.type === 'shell') && (this.m.image === '')) ? '5s' : '10s');
        },
        // A program's command as saved, in the lines its field shows
        cmd_before: function () {
            return service_command_lines(this.model.command);
        },
        // Each line of the command marked against the saved one, and its changes
        cmd_diff: function () {
            if (this.cmd === null) {
                return {marks: [], changes: []};
            }
            return service_command_diff(this.cmd_before.lines, this.cmd.text.split('\n'));
        },
        // Another kind is picked: what the new one needs is asked in the same save, since a kind with
        // nothing said about what runs is not a service at all
        kind_changing: function () {
            return (this.creating === false) && (this.m.type !== this.model.type);
        },
        // How it starts: a program with no port has nobody to visit it, and starts with serviceman
        starts_now: function () {
            return start_of(this.m);
        },
        starts_saved: function () {
            return start_of(this.model);
        },
        start_options: function () {
            const is_unvisited = (this.m.type === 'shell') && (this.m.port === '');
            return ['on_demand', 'always'].map(v => ({value: v, label: START_LABELS[v], disabled: (v === 'on_demand') && is_unvisited, title: ((v === 'on_demand') && is_unvisited) ? 'It has no port to be visited at' : undefined}));
        },
        // How long after its last visit it sleeps, 'never', or a time: the one it has, else the one
        // that is given. What starts with serviceman is never put to sleep, whatever time it has
        sleeps_now: function () {
            return ((this.starts_now === 'always') || this.m.never_stop) ? 'never' : (this.m.stop_after_idle || this.given.stop_after_idle);
        },
        // A few times worth one press, the one given and the one saved among them, then never
        sleep_options: function () {
            const {given, model} = this;
            const stays_up = (this.starts_now === 'always');
            const times = Array.from(new Set(IDLE_STEPS.concat(given.stop_after_idle, model.stop_after_idle || [], this.m.stop_after_idle || [])));
            const said = stays_up ? {disabled: true, title: 'It starts with serviceman, and stays up'} : {};
            const options = times.sort((a, b) => duration_ms(a) - duration_ms(b)).map(v => Object.assign({value: v, label: v, title: (v === given.stop_after_idle) ? 'The default' : undefined}, said));
            return options.concat({value: 'never', label: 'never'});
        },
        // The machine a program runs on, as one of the two things it can run in
        machine_itself: function () {
            const {text} = this.m.places[0];
            const found = this.remotes.find(v => (v.name === text));
            return (found === undefined) ? 'the machine itself' : `${found.title || found.name} itself`;
        },
        // The first machine it does not run on yet, to fall back on; '' for none left
        place_free: function () {
            const found = this.places.find(v => this.m.places.every(vv => (vv.text !== v.value)));
            return (found === undefined) ? '' : found.value;
        },
        name_hint: function () {
            const folder = ((this.m.type === 'files') && (this.m.folder === '')) ? ' and its folder in apps/' : '';
            return (this.m.type === 'files') ? `Lowercase letters, digits, - and _. The addresses made of it${folder} go with a new one` : 'Lowercase letters, digits, - and _. It names the container and the folder';
        },
        // A service with nothing set but what serviceman gives
        blank: function () {
            return form_from_service(null, this.defaults);
        },
        // Whether the form was opened from a machine's page, for a new service on that machine
        from_machine: function () {
            return this.places.some(v => v.value === this.remote);
        },
        // The machine a new service is given: the one it was added from, or the first there is
        place_default: function () {
            const found = this.places.find(v => v.value === this.remote);
            return (found === undefined) ? this.places[0].value : found.value;
        },
        places: function () {
            const out = [];
            const tags = [];
            for (const item of this.remotes) {
                out.push({value: item.name, label: this.remote_text(item)});
                for (const tag of item.tags) {
                    if (tags.includes(tag) === false) {
                        tags.push(tag);
                    }
                }
            }
            for (const tag of tags.sort()) {
                out.push({value: `#${tag}`, label: `#${tag} — any machine with the tag`});
            }
            return out;
        },
        scaling_on: function () {
            return parseInt(this.m.max, 10) > 1;
        },
        // What the two numbers come to, said as a sentence, because nobody multiplies copies by
        // concurrency in their head while filling in a form
        pool_words: function () {
            const each = parseInt(this.m.concurrency, 10);
            if ((Number.isFinite(each) === false) || (each < 1)) {
                return 'Empty takes everything that arrives, so nothing ever waits in line.';
            }
            const copies = this.scaling_on ? (parseInt(this.m.max, 10) || 1) : 1;
            return `${(copies === 1) ? 'One copy takes' : `${copies} copies take`} ${copies*each} at once; the next one waits in line.`;
        },
        // The address a new docker service answers on when none is given: its name, under the
        // control page's own domain — serviceman.localhost gives grafana.localhost
        easy_host: function () {
            const name = this.model_now().name;
            if ((this.creating === false) || ((this.made_short === false) && (this.simple === false)) || (/^[a-z0-9][a-z0-9_-]*$/.test(name) === false)) {
                return '';
            }
            return this.host_from_name(name);
        },
        // A proxy's socket unless another is typed: named after it, in its agent's home, or in
        // serviceman's own folder on its side
        socket_default: function () {
            const name = (this.m.name === '') ? this.easy_name : this.m.name;
            const file = `${(name === '') ? 'agency' : name}.sock`;
            return (this.m.places[0].text === '') ? `${this.state_folder}/sockets/${file}` : `~/${file}`;
        },
        state_folder: function () {
            return ((this.folder === undefined) || (this.folder === null) || (this.folder === '')) ? 'data' : this.folder;
        },
        easy_name: function () {
            if ((this.m.type === 'shell') && this.made_short && (this.app_files !== null)) {
                return name_free(this.app_files.name, this.names || []);
            }
            if ((this.m.type === 'files') && this.simple && (this.m.folder !== '')) {
                return name_free(name_from_folder(this.m.folder), this.names || []);
            }
            if ((this.m.type !== 'docker') || (this.m.image === '')) {
                return '';
            }
            return name_free(name_from_image(this.m.image), this.names || []);
        },
        // The user a program runs as on its machine: its agent's own; '' while it has not said
        run_user: function () {
            const found = this.remotes.find(v => v.name === this.m.places[0].text);
            return ((found === undefined) || (found.machine === null) || (found.machine === undefined) || (typeof found.machine.user !== 'string')) ? '' : found.machine.user;
        },
        // The machine whose folders a program's own is picked from: the first it runs on, '' for
        // none yet, and for a tag
        cwd_machine: function () {
            const first = this.m.places[0].text;
            return first.startsWith('#') ? '' : first;
        },
        cwd_base: function () {
            return remote_fs_base(this.cwd_machine);
        },
        // What a folder that is not there comes to: an install line has it made, and docker makes
        // one it is to mount
        cwd_none: function () {
            if (this.m.install !== '') {
                return 'it will be made for the install line';
            }
            return (this.m.image === '') ? 'the program does not start until it is there' : 'docker will make it, empty';
        },
        // What is to be known of the folder before it is saved, {text, tone}; null for nothing
        cwd_says: function () {
            if (this.m.cwd.startsWith('~')) {
                return {text: 'Write it from /: ~ is not the home folder here.', tone: 'warn'};
            }
            return this.m.cwd.startsWith('/') ? folder_found_said(this.cwd_found, this.m.cwd, (this.m.install === '') ? this.cwd_none : '') : null;
        },
        // Where the machine's agent keeps everything it installs, null while it has not said
        app_home: function () {
            const found = this.remotes.find(v => v.name === this.m.places[0].text);
            return ((found === undefined) || (found.machine === null) || (found.machine.services === null)) ? null : found.machine.services.replace(/\/+$/, '');
        },
        // The app's folder on its machine: serviceman's choice, a folder of its own named after it
        app_dir: function () {
            const name = (this.m.name === '') ? this.easy_name : this.m.name;
            return ((this.app_home === null) || (name === '')) ? '' : `${this.app_home}/${name}`;
        },
        // A new docker image is written as a folder of its own on its machine, as an app folder
        // is sent there (compose_from_image): on one machine whose agent says where it installs,
        // as one copy. A tag, a list of machines or copies run it with docker run, as before.
        image_folder: function () {
            const places = this.m.places.map(v => v.text).filter(v => v !== '');
            const max = this.m.max;
            return this.creating && (this.what === 'docker') && (this.m.type === 'docker') && (places.length === 1) && (places[0].startsWith('#') === false) && (this.app_home !== null) && ((max === '') || (Number(max) <= 1));
        },
        // ...as the Check step and its card say it
        image_folder_said: function () {
            const name = (this.m.name === '') ? this.easy_name : this.m.name;
            const files = ['compose.yaml'].concat(this.m.env.some(v => v.name !== '') ? ['env'] : [], ['data/']);
            return `written as services/${name} on ${this.m.places[0].text}: ${files.join(', ')}`;
        },
        // What runs in the app folder picked, in order: bin/configure and bin/build once, for
        // those it has, then bin/run
        app_steps: function () {
            if ((this.app_files !== null) && (this.app_files.compose !== null)) {
                return `docker compose up -d with its ${this.app_files.compose}`;
            }
            const setup = (this.app_files === null) ? '' : app_setup_text(this.app_files);
            return (setup === '') ? 'bin/run, with nothing to configure or build first' : `${setup} once, then bin/run`;
        },
        // Whether what is made fills itself in from the short form: an image always does, an
        // app folder while it is made there
        made_short: function () {
            return (this.m.type === 'docker') || (this.simple && ((this.what === 'app') || (this.what === 'socket')));
        },
        // The port an app folder is given: the first one no program of serviceman's is given
        // and its machine does not listen on now
        app_port: function () {
            const taken = (this.ports_taken || []).concat(this.ports_busy);
            let out = APP_PORT_FIRST;
            while (taken.includes(out)) {
                out++;
            }
            return out;
        },
        // The entry, and the forwards that are part of it when this save writes them
        config_text: function () {
            const model = this.model_now();
            const entry = JSON.stringify(this.entry_of(model), null, 4);
            const forwards = this.forwards_written(model);
            return (forwards === null) ? entry : `${entry}\n\n"forwards", the ones that are part of it:\n${JSON.stringify(forwards, null, 4)}`;
        },
        // A folder of files is served from its path down whatever this says: its files are at
        // the root of its folder
        prefix_on: function () {
            return (this.m.type !== 'files') && this.m.hosts.some(v => v.text.includes('/'));
        },
        // Whether the service as saved already answers on a path; its choice about the path
        // is then its own, and a new path does not overrule it
        saved_has_path: function () {
            return this.model.hosts.some(v => v.text.includes('/'));
        },
        prefix_example: function () {
            const host = this.m.hosts.find(v => v.text.includes('/'));
            const prefix = (host === undefined) ? '' : host.text.slice(host.text.indexOf('/')).replace(/\/+$/, '');
            return {asked: `${prefix}/x`, seen: '/x'};
        },
        busy_up_percent: {
            get: function () {
                return share_percent(this.m.busy_up);
            },
            set: function (text) {
                this.m.busy_up = percent_share(text);
            },
        },
        busy_down_percent: {
            get: function () {
                return share_percent(this.m.busy_down);
            },
            set: function (text) {
                this.m.busy_down = percent_share(text);
            },
        },
        // What is wrong as the fields stand, by the field it is wrong in. Something typed that
        // cannot work is said at once; a field nobody has filled in yet waits for Save.
        problems: function () {
            const out = {};
            const model = this.m;
            for (const row of model.hosts) {
                if (/^[a-z][a-z0-9+.-]*:\/\//i.test(row.text)) {
                    out.hosts = 'An address is a hostname, not a URL: leave the scheme off.';
                }
                else if (/\s/.test(row.text)) {
                    out.hosts = 'An address has no spaces in it.';
                }
                else if (/^[^/]*:\d+/.test(row.text)) {
                    out.hosts = 'An address has no port: serviceman answers it on its own port. Leave the :port off.';
                }
            }
            if ((model.type === 'external') && /^[a-z][a-z0-9+.-]*:\/\//i.test(model.upstream)) {
                out.upstream = 'host:port, not a URL: leave the scheme off — 127.0.0.1:8081.';
            }
            if (model.type === 'docker') {
                const port = this.model_now().port;
                if (port === '') {
                    if (this.tried) {
                        out.port = 'A port is needed — the one it listens on inside.';
                    }
                }
                else if (/^\d+$/.test(port) === false) {
                    out.port = 'A port is a whole number — the one it listens on inside.';
                }
            }
            const places = model.places.map(v => v.text).filter(v => v !== '');
            if (model.volumes.some(v => v.target !== '') && ((places.length > 1) || places.some(v => v.startsWith('#')))) {
                out.places = 'It keeps something, and what it keeps stays on one machine — name one, not a list and not a tag.';
            }
            if (this.tried && ((model.type === 'docker') || (model.type === 'shell')) && (places.length === 0) && (this.places.length > 0)) {
                out.places = 'It runs on a machine with an agent — pick one.';
            }
            if (this.tried && this.way_on('image') && (model.image === '') && (this.creating === false)) {
                out.image = 'Which docker image does it run in?';
            }
            if (this.tried && (this.model_now().type === 'shell') && (this.model_now().command === '') && (this.model_now().argv === '')) {
                out.command = 'A program needs the line that runs it.';
            }
            // A line that ends in \ goes on in the next: a # on it makes a comment of the rest of
            // the command, the lines after it too
            if (this.cmd !== null) {
                const lines = this.cmd.text.split('\n');
                const at = lines.findIndex(v => /\\\s*$/.test(v) && (/['"]/.test(v) === false) && /(^|\s)#/.test(v));
                if (at !== -1) {
                    out.command = `Line ${at + 1} has a # in it and goes on in the next: everything after the # is a comment, the lines after it too. Take it out, or end the line there.`;
                }
            }
            if ((model.type === 'shell') && this.simple && this.creating && (this.what === 'app')) {
                if (this.tried && (this.app_files === null)) {
                    out.cwd = 'Pick the app: its folder, or a .zip of it.';
                }
                else if ((this.app_files !== null) && (this.app_files.problem !== null)) {
                    out.cwd = this.app_files.problem;
                }
                else if ((this.app_files !== null) && (this.app_home === null) && (places.length > 0) && (places[0].startsWith('#') === false)) {
                    out.cwd = `${this.place_text(places[0])} has not said where its agent keeps what it installs: it has not dialled in since its agent was updated. Once it has, the app goes there.`;
                }
                if ((places.length > 0) && places[0].startsWith('#')) {
                    out.places = 'An app folder is on one machine: pick that one, not a tag.';
                }
            }
            if ((model.type === 'files') && (model.folder === '') && (model.github !== '') && (github_address_parse(model.github) === null)) {
                out.github = 'A repository as the browser shows it, https://github.com/you/games, or a folder in it.';
            }
            if (this.tried && (model.type === 'external') && (model.upstream === '') && (this.model_now().socket === '')) {
                out.upstream = 'Where it already answers is needed, as host:port, or the socket file it listens on.';
            }
            else if (this.tried && (model.type === 'external') && this.way_on('socket') && (this.model_now().socket === '')) {
                out.socket = 'Which socket file does it listen on?';
            }
            if ((model.type === 'external') && (places.length > 0) && places[0].startsWith('#')) {
                out.places = 'It runs on one machine: pick that one, not a tag.';
            }
            if ((model.type === 'external') && (places.length > 0) && (model.socket !== '') && (model.socket.startsWith('/') === false) && (model.socket.startsWith('~/') === false)) {
                out.socket = 'On a machine, the path of the socket file from / or from ~/: ~/agency.sock.';
            }
            // An app not picked yet is said once, where it is picked: the name comes from it
            const unpicked = (model.type === 'shell') && this.simple && this.creating && (this.what === 'app') && (this.app_files === null);
            if (this.tried && (this.model_now().name === '') && (unpicked === false)) {
                out.name = 'A service needs a name.';
            }
            else if ((model.name !== '') && (/^[a-z0-9][a-z0-9_-]*$/.test(model.name) === false)) {
                out.name = 'Lowercase letters, digits, - and _ only, starting with a letter or a digit.';
            }
            const variable = model.env.map(v => this.env_said(v)).find(v => (v !== ''));
            if (variable !== undefined) {
                out.env = variable;
            }
            const secret = (model.type === 'shell') ? model.secrets.map(v => this.secret_said(v)).find(v => (v.name !== '') || (v.value !== '')) : undefined;
            if (secret !== undefined) {
                out.secrets = secret.name || secret.value;
            }
            if (this.brought_open && (this.brought_says.problem !== null)) {
                out.brought = this.brought_says.problem;
            }
            return out;
        },
        problem_count: function () {
            return Object.keys(this.problems).length;
        },
    },
    watch: {
        // Picked in the head's ⋯ while the cards are there already
        start: function () {
            this.start_take();
        },

        // Read again, after a save, or since its note or its repository changed it: what is typed and
        // not saved stays as it is typed, over what the config has now
        original: async function (entry) {
            const kept = await this.kept_read();

            // Read once more while its secrets were on their way
            if (entry !== this.original) {
                return;
            }
            const model = Object.assign(model_from(entry, this.defaults, this.tied), (kept === null) ? {secrets: this.model.secrets, env_kept: this.model.env_kept} : kept);
            const is_command_typed = this.news.command;
            this.draft = model_typed(model, this.model, this.draft);
            this.model = model;
            if (is_command_typed === false) {
                this.cmd = (this.draft.type === 'shell') ? cmd_from(this.draft.command) : null;
            }
        },
        // Another kind has other cards, and only a program has a command
        'm.type': function (type) {
            if (this.creating === false) {
                this.cmd = (type === 'shell') ? cmd_from(this.m.command) : null;
                this.cards_lay();
            }
        },
        // The next change is not saved yet
        'foot_changes.length': function (count) {
            if (count > 0) {
                this.saved_says = '';
                this.$nextTick(this.bar_clear);
            }
        },

        // While a new one is made, the machine given by default follows the kind: something
        // already running starts on this host, a proxy (the short form's) in serviceman's own
        // data/ folder unless the form was opened from a machine's page, a container or a
        // program on the default machine
        'model.type': function (type) {
            if (this.creating === false) {
                return;
            }
            const place = this.model.places[0];
            if ((type === 'external') && this.simple && this.from_machine) {
                return;
            }
            if ((type === 'external') && (place.text === this.place_given)) {
                place.text = '';
            }
            else if ((type !== 'external') && (place.text === '') && (this.places.length > 0)) {
                place.text = this.place_default;
                this.place_given = place.text;
            }
        },
        // A path typed into a new address takes the path off, unless somebody has said otherwise
        prefix_on: function (on) {
            if (on && (this.strip_touched === false) && (this.creating || (this.saved_has_path === false))) {
                this.m.strip_prefix = true;
            }
        },
    },
    unmounted: function () {
        clearTimeout(this.saved_timer);
    },
    methods: {
        plural,

        // Led here by the head's ⋯: to its name for Rename, to its repository, or to be asked before
        // it is removed, in view
        start_take: function () {
            const {start} = this;
            if ((typeof start !== 'string') || (start === '') || (this.laid.length === 0)) {
                return;
            }
            this.$emit('start_taken');
            this.removing = this.removing || (start === 'remove');
            this.led_to = (start === 'github') ? start : '';
            this.$nextTick(function () {
                const found = this.$el.querySelector(`#svc-${start}`);
                if (found !== null) {
                    found.scrollIntoView({block: 'center'});
                }
                if (start === 'name') {
                    const field = this.$el.querySelector('#set-name');
                    field.focus({preventScroll: true});
                    field.select();
                }
            });
        },
        // Asked at the foot of the page, in view with its answers
        remove_ask: async function () {
            this.removing = true;
            await this.$nextTick();
            this.$el.querySelector('#svc-remove').scrollIntoView({block: 'nearest'});
        },
        // What is typed in a card that the page put among these, or null for nothing
        beside_take: function (change) {
            this.beside = change;
        },
        // When a model of it runs, a label and its words each, as the fields of the card say it
        policy_said: function (model) {
            const {given} = this;
            return [
                ['starts', START_LABELS[start_of(model)]],
                ['sleeps after', model.never_stop ? 'never' : (model.stop_after_idle || given.stop_after_idle)],
                ['restarts', RESTART_OPTIONS.find(v => (v.value === model.restart)).label],
                ['tries', String(model.start_tries || given.start_tries)],
                ['start timeout', model.start_timeout || given.start_timeout],
                ['stop timeout', model.stop_timeout || this.stop_timeout_given],
                ['request timeout', model.never_request_timeout ? 'never' : (model.request_timeout || given.request_timeout)],
            ];
        },
        // Where each card stands, once for as long as Settings is open: none moves as it is filled in
        cards_lay: function () {
            this.laid = service_cards_laid(this.m, {lines: (this.cmd === null) ? 1 : this.cmd.text.split('\n').length, picked: this.env_picked.length, beside: BESIDE.filter(v => (this.$slots[v] !== undefined))});
        },
        // Whether a field that is seldom set is in sight: once it is, saved or typed, and with its
        // card's More pressed
        is_shown: function (card, field) {
            return (this.more[card] === true) || is_field_set(this.model, field, this.blank) || is_field_set(this.m, field, this.blank);
        },
        // A docker image, or a socket file, stands beside another way: whether it is the one pressed;
        // until either is, by whether it has something
        way_on: function (field) {
            return (this.ways[field] === undefined) ? (this.m[field] !== '') : this.ways[field];
        },
        // The other way pressed: what its field had is put aside, to be there when it is pressed again
        way_set: function (field, on) {
            if (on === this.way_on(field)) {
                return;
            }
            if (on === false) {
                this.aside[field] = this.m[field];
            }
            this.m[field] = on ? (this.aside[field] || this.model[field]) : '';
            this.ways[field] = on;
            if (on) {
                this.$nextTick(() => this.$el.querySelector(`#set-${field}`).focus());
            }
        },
        // The time that is given, picked again where nothing was said, says nothing again; nor does
        // the one that is picked already
        sleep_set: function (text) {
            if (text === this.sleeps_now) {
                return;
            }
            this.m.never_stop = (text === 'never');
            if (text !== 'never') {
                this.m.stop_after_idle = ((text === this.given.stop_after_idle) && (this.model.stop_after_idle === '')) ? '' : text;
            }
        },
        // The machines to pick from, and the one it has when it is there no more
        places_with: function (row, options) {
            if ((row.text === '') && (this.m.type !== 'external')) {
                return [{value: '', label: 'a machine…'}].concat(options);
            }
            const is_there = (row.text === '') || options.some(v => (v.value === row.text));
            return is_there ? options : [{value: row.text, label: `${row.text} (not among the machines)`}].concat(options);
        },
        // A new row to type into, or the last one while it is empty still
        row_begin: function (rows, row) {
            const last = rows[rows.length - 1];
            if ((last === undefined) || (row_text(last) !== row_text(row))) {
                this.row_add(rows, row);
            }
            this.row_focus(rows[rows.length - 1]);
        },
        target_begin: function () {
            this.target_add();
            this.row_focus(this.m.brought.targets[this.m.brought.targets.length - 1]);
        },
        // The whole of a row in view, the cursor in its first field
        row_focus: async function (row) {
            await this.$nextTick();
            const found = this.$el.querySelector(`[data-row="${CSS.escape(row.key)}"]`);
            found.scrollIntoView({block: 'nearest'});
            found.querySelector('input, select').focus({preventScroll: true});
        },
        // Whether a row is not as it is saved, a new one once something is in it
        is_row_new: function (field, row) {
            const saved = this.model[field].find(v => (v.key === row.key));
            return (saved === undefined) ? (is_row_empty(row) === false) : (row_text(saved) !== row_text(row));
        },
        // What is wrong in one row of variables, or ''
        env_said: function (row) {
            if (row.name === '') {
                return (this.tried && (row.value !== '')) ? 'A variable needs a name: one has a value and no name.' : '';
            }
            if (this.m.env_kept.some(v => (v.name === row.name))) {
                return `${row.name} is there twice, and the one kept for it wins: type its new value there, or take one of the two away.`;
            }
            return this.m.env.some(v => ((v !== row) && (v.name === row.name))) ? `${row.name} is there twice: take one of the two away.` : '';
        },
        host_from_name: function (name) {
            const host = ((this.control === undefined) || (this.control === null) || (typeof this.control.host !== 'string')) ? 'localhost' : this.control.host;
            const at = host.indexOf('.');
            // A hostname has no _ in it: speedtest_laptop answers on speedtest-laptop
            return `${name.replace(/_/g, '-')}.${(at === -1) ? host : host.slice(at + 1)}`;
        },
        // The model Save sends. A new docker service left without a name is named after its
        // image, one left without a port takes the one its image names, or 80, and one left
        // without an address answers on its name — what the empty boxes say they stand for.
        model_now: function () {
            const model = this.m;
            if ((this.creating === false) || ((this.made_short === false) && (this.simple === false))) {
                return model;
            }
            const name = (model.name === '') ? this.easy_name : model.name;
            const out = Object.assign({}, model, {name});
            if (model.type === 'docker') {
                out.port = (model.port === '') ? String((this.detected_port === null) ? 80 : this.detected_port) : model.port;
                if (this.image_folder) {
                    // The image, written as a folder of its own on its machine, runs from there
                    Object.assign(out, {image_folder: true, cwd: this.app_dir});
                }
            }
            else if ((model.type === 'external') && (this.what === 'socket')) {
                // A proxy's socket is named after it unless another is typed
                out.socket = (model.socket === '') ? this.socket_default : model.socket;
                out.upstream = '';
            }
            else if (model.type === 'external') {
                out.socket = '';
            }
            else if ((model.type === 'shell') && (this.what === 'program')) {
                // A program on its machine, on the first port free there unless another is typed
                out.port = (model.port === '') ? String(this.app_port) : model.port;
            }
            else if ((model.type === 'shell') && (this.app_files !== null) && (this.app_files.compose !== null)) {
                // An app folder with a compose file is a docker service kept as that folder, in
                // the folder serviceman gives it, on the port it publishes
                Object.assign(out, {type: 'docker', compose: true, command: '', install: '', port: String(this.app_files.compose_port), image: '', cwd: this.app_dir});
            }
            else if (model.type === 'shell') {
                // An app folder is one shape of program: bin/run on its port, bin/configure and
                // bin/build first when the folder has them, in the folder serviceman gives it
                const files = this.app_files;
                const setup = (files !== null) && (files.configure || files.build);
                Object.assign(out, {command: 'bin/run', install: setup ? app_setup_line : '', port: String(this.app_port), image: '', cwd: this.app_dir});
            }
            if ((name !== '') && model.hosts.every(v => v.text === '')) {
                out.hosts = [{key: 'easy', text: this.host_from_name(name)}];
            }
            return out;
        },
        // What Save writes for a model, and what the page shows it will: the entry the config
        // file has, changed where the cards changed it (service_from_form), so what no card
        // shows stays in the file. A clone starts from the entry it copies; a new service is
        // its fields alone.
        entry_of: function (model) {
            const written = json_from_service(model, this.defaults);
            const entry = (this.original !== null) ? this.original : ((this.source === undefined) ? null : this.source);
            return (entry === null) ? written : service_from_form(entry, json_from_service(form_from_service(entry, this.defaults), this.defaults), written);
        },
        // The line a closed card of a new one shows: what is there, and what is worth a look
        summary_of: function (id, model) {
            const lines = [];
            let warn = '';

            if (id === 'ports') {
                const said = brought_said(model.brought, this.program_of(model));
                if ((model.brought.targets.length === 0) && (model.brought.kept.length === 0)) {
                    lines.push('none — it is reached on its machine alone');
                }
                for (let i = 0, end = model.brought.targets.length; i < end; ++i) {
                    const target = model.brought.targets[i];
                    const there = (target.kind === 'socket') ? said.targets[i].value : `port ${said.targets[i].value}`;
                    lines.push(`${said.port.value} → ${(target.remote === null) ? 'this host' : this.place_text(target.remote)} · ${there}`);
                }
                for (const item of model.brought.kept) {
                    lines.push(`${item.label}, written by hand`);
                }
                if ((model.brought.targets.length > 0) && (model.port !== '') && (model.start !== 'always')) {
                    warn = 'it sleeps when idle, and a connection to its port over there does not wake it';
                }
            }
            if (id === 'keep') {
                const said = this.keeps_of(model);
                lines.push(...said.lines);
                warn = said.warn;
                // An app folder is its own storage: it stays, its data/ outlives a new version, and
                // what it writes to data/logs/ is sent to Logline where its machine sends any
                if ((model.type === 'shell') && (model.command === 'bin/run') && model.cwd.startsWith('/')) {
                    lines.push(this.app_logs_text(model.places[0].text));
                }
                if ((model.type === 'shell') && (this.secrets_trouble !== '')) {
                    lines.push('its secrets could not be read');
                }
                else if ((model.type === 'shell') && (model.secrets.length > 0)) {
                    lines.push(plural_words(model.secrets.length, 'secret', 'secrets'));
                }
            }
            if (id === 'policy') {
                if ((model.start === 'always') || ((model.type === 'shell') && (model.port === ''))) {
                    lines.push('starts with serviceman and stays up');
                }
                else if (model.never_stop) {
                    lines.push('starts at the first request, never sleeps');
                }
                else {
                    lines.push(`starts at the first request, sleeps after ${(model.stop_after_idle === '') ? `the default ${this.given.stop_after_idle}` : model.stop_after_idle} idle`);
                }
                lines.push({on_failure: 'restarts when it stops badly', always: 'restarts whenever it stops', never: 'never restarted'}[model.restart]);
                if (model.never_request_timeout) {
                    lines.push('requests wait forever');
                }
                else if (model.request_timeout !== '') {
                    lines.push(`requests wait ${model.request_timeout}`);
                }
            }
            if (id === 'scale') {
                const max = parseInt(model.max, 10);
                lines.push((max > 1) ? `${model.min || '0'} to ${max} copies` : 'one copy');
                lines.push((model.concurrency === '') ? 'each takes every request' : `${model.concurrency} requests each`);
                if (model.autoscale && (model.concurrency !== '')) {
                    lines.push('follows the load');
                }
            }
            return {lines, warn};
        },
        // What a service keeps, and where; by the whole path where it runs on one machine, and its
        // agent said where it installs
        keeps_of: function (model) {
            const places = model.places.map(v => v.text).filter(v => v !== '');
            const found = (places.length === 1) ? this.remotes.find(v => v.name === places[0]) : undefined;
            const machine = (found === undefined) ? null : found.machine;
            const home = (machine && (typeof machine.services === 'string')) ? machine.services.replace(/\/+$/, '') : null;
            return service_keeps_said(model, home, (this.runs_in === undefined) ? null : this.runs_in);
        },
        // Where an app's data/logs/ goes: Logline, when its machine sends its lines there
        app_logs_text: function (place) {
            const found = this.remotes.find(v => v.name === place);
            if ((found === undefined) || (found.logline.endpoint === null)) {
                return 'data/logs/ stays on the machine: no Logline is set';
            }
            return (found.logline.logs === 'all') ? 'data/logs/ goes to Logline' : `data/logs/ would go to Logline: ${this.place_text(place)} sends nothing there now`;
        },
        place_text: function (value) {
            const found = this.remotes.find(v => v.name === value);
            return (found === undefined) ? value : this.remote_text(found);
        },
        // Which machine, as the rail names it: a remote by its title
        remote_text: function (view) {
            return `${view.title || view.name}${(view.phase === 'online') ? '' : ' (offline)'}`;
        },
        kvm_trouble_of: function (model) {
            const found = this.remotes.find(v => (v.name === model.places[0].text));
            return ((model.image === '') || (model.devices.length === 0) || (found === undefined)) ? '' : kvm_said(found);
        },
        section_open: function (id) {
            this.note = '';
            this.bad = false;
            this.opened[id] = true;
            // Opened to bring its port over, it offers the first machine at once
            if ((id === 'ports') && (this.m.brought.targets.length === 0) && (this.m.brought.kept.length === 0)) {
                this.target_add();
            }
        },
        // A closed optional card goes back to serviceman's defaults, so what it says is true
        section_close: function (id) {
            const blank = form_from_service(null, this.defaults);
            const fields = {
                keep: ['volumes', 'secrets'],
                policy: ['start', 'restart', 'stop_after_idle', 'never_stop', 'start_timeout', 'stop_timeout', 'request_timeout', 'never_request_timeout', 'start_tries'],
                scale: ['min', 'max', 'concurrency', 'warmup_queue', 'warmup_wait', 'scale_down_after', 'autoscale', 'busy_up', 'up_for', 'busy_down', 'down_for', 'cool_down'],
                ports: ['brought'],
            }[id] || [];
            for (const name of fields) {
                this.model[name] = blank[name];
            }
            this.opened[id] = false;
        },
        // Everything typed and not saved is as it was
        cancel: function () {
            this.draft = model_copy(this.model);
            this.cmd = (this.draft.type === 'shell') ? cmd_from(this.draft.command) : null;
            this.settle();
            if (this.beside !== null) {
                this.beside.cancel();
            }

            // What a save left half-way did change is read again, so the fields say what is so
            if (this.half !== '') {
                this.$emit('saved', this.half);
                this.half = '';
            }
        },
        // Nothing waits for Save: the page is as it was opened, but for the cards whose More is pressed
        settle: function () {
            this.ways = {};
            this.aside = {};
            this.tried = false;
            this.strip_touched = false;
            this.report('', false);
        },
        strip_set: function (on) {
            this.m.strip_prefix = on;
            this.strip_touched = true;
        },
        // A pasted docker run line is not an image name — it is most of the card. What it
        // carries is put where it belongs, and what it filled in is said.
        docker_run_take: function (line) {
            const said = [];
            const model = this.m;
            model.image = line.image;
            if ((line.name !== '') && (model.name === '')) {
                model.name = line.name;
                said.push(`named ${line.name}`);
            }
            if (line.port !== '') {
                model.port = line.port;
                said.push(`port ${line.port}`);
            }
            if (line.network !== '') {
                model.network = line.network;
                said.push(`network ${line.network}`);
            }
            for (const row of line.env) {
                this.row_add(model.env, row);
            }
            for (const row of line.volumes) {
                this.row_add(model.volumes, row);
            }
            if (line.env.length > 0) {
                said.push(plural_words(line.env.length, 'variable', 'variables'));
            }
            if (line.volumes.length > 0) {
                said.push(plural_words(line.volumes.length, 'path', 'paths'));
                if (this.creating) {
                    this.opened.keep = true;
                }
            }
            this.report(`read from the line: ${said.join(', ')}`, false);
        },
        // A line pasted or dropped into the box is read at once, from the input event that put it
        // there, as the box holds it
        image_input: function (event) {
            if ((event.inputType === 'insertFromPaste') || (event.inputType === 'insertFromDrop')) {
                this.m.image = event.target.value.trim();
                this.image_change();
            }
        },
        // The short form's two kinds: what the other one needs is asked of its machine now
        short_kind: function (type) {
            this.m.type = type;
            this.$nextTick(function () {
                const field = ({docker: this.$refs.image, shell: this.$refs.pick, external: this.$refs.short_name})[type];
                if (field !== undefined) {
                    field.focus();
                }
            });
            if (type === 'shell') {
                this.ports_read();
            }
        },
        // A tile of the first step: its kind, and the machine it needs. A database is made on
        // the Databases page.
        what_pick: function (key) {
            const item = WHAT.find(v => v.key === key);
            if (item.type === null) {
                this.$emit('databases');
                return;
            }
            this.what = key;
            this.m.type = item.type;
            if (item.type === 'shell') {
                this.ports_read();
            }
        },
        // Back to any step, and on to the next one when this one has what it needs
        step_go: function (index) {
            if ((index > this.step) && (this.next_ok.ok === false)) {
                return;
            }
            this.step = index;
            this.$nextTick(function () {
                const field = ({source: ({docker: this.$refs.image, app: this.$refs.pick, program: this.$refs.command, files: this.$refs.folder_path, external: this.$refs.upstream})[this.what]})[this.steps[Math.min(this.step, this.steps.length - 1)].key];
                if (field !== undefined) {
                    field.focus();
                }
            });
        },
        step_to: function (key) {
            this.mode = 'steps';
            this.step = this.steps.findIndex(v => v.key === key);
        },
        machine_pick: function (value) {
            this.m.places[0].text = value;
            this.place_change();
        },
        // New remote, and back here once it is made, with every answer and that machine picked
        machine_add: function () {
            const index = this.steps.findIndex(v => v.key === 'machine');
            this.$emit('machine', {model: model_copy(this.model), what: this.what, step: (index === -1) ? this.step : index, mode: this.mode, app_files: this.app_files});
        },
        signed_in_pick: function () {
            if (this.m.auth === '') {
                this.m.auth = this.walls_here[0].name;
            }
        },
        // One of the rest, changed in the whole form, its card open
        rest_change: function (id) {
            this.all_settings();
            this.section_open(id);
        },
        // What the second step said, in a few words: the image, the app, the line, the folder,
        // the socket or the address it answers at
        source_answer: function (now) {
            return ({docker: now.image, app: (this.app_files === null) ? '' : this.app_files.label, program: now.command || now.argv, files: now.folder, socket: now.socket, external: now.upstream})[this.what] || '';
        },
        source_sub: function (now) {
            if ((this.what === 'docker') && now.image_folder) {
                return `port ${now.port}, ${this.image_folder_said}`;
            }
            if ((this.what === 'docker') || (this.what === 'program')) {
                return (now.port === '') ? '' : `port ${now.port}`;
            }
            if (this.what === 'app') {
                if ((this.app_files !== null) && (this.app_files.compose !== null)) {
                    return `${this.app_steps}, port ${this.app_files.compose_port} inside`;
                }
                return (this.app_files === null) ? '' : `${this.app_steps}, on port ${this.app_port}`;
            }
            return '';
        },
        place_change: function () {
            if (this.m.type === 'docker') {
                this.image_change();
                return;
            }
            if (this.m.type === 'shell') {
                this.ports_read();
            }
        },
        // The whole form takes over from what the short one would make
        all_settings: function () {
            if (this.m.type === 'shell') {
                Object.assign(this.model, this.model_now());
            }
            this.simple = false;
        },
        app_picked: async function (event) {
            const picked = await app_files_pick(event.target);
            event.target.value = '';
            await this.app_take(picked);
        },
        app_dropped: async function (event) {
            this.drop_over = false;
            await this.app_take(await app_files_pick(event.dataTransfer));
        },
        // A folder or a zip is read here: what is in it, under its one top folder when it has
        // one, and whether that is an app folder. It names the app.
        app_take: async function (picked) {
            if (picked === null) {
                return;
            }
            if (this.m.type !== 'shell') {
                this.short_kind('shell');
            }
            if (picked.several !== undefined) {
                this.app_files = Object.assign(app_entries_read(`${picked.several} things`, [], `${picked.several} things were dropped at once: drop one, the app's folder or its zip.`), {name: ''});
                return;
            }
            const read = (picked.file !== undefined) ? await app_zip_read(picked.file) : app_folder_read(picked.folder);
            // A docker service's folder answers on the port its compose file publishes: read here,
            // as serviceman finds its container by it
            const port = (read.compose === null) ? null : await compose_port_read(read);
            if ((read.compose !== null) && (read.problem === null) && (port === null)) {
                read.problem = `${read.label}: its ${read.compose} publishes no port, and visitors reach the container that publishes one, as ports: ["127.0.0.1::80"] says.`;
            }
            this.app_files = Object.assign(read, {name: name_from_folder(read.label.replace(/\.zip$/i, '')), compose_port: port});
        },
        size_text: function (bytes) {
            return format_bytes(bytes);
        },
        // The ports the machine listens on now; a machine that cannot say leaves the list empty
        ports_read: async function () {
            const place = this.m.places[0].text;
            if ((place === '') || place.startsWith('#')) {
                return;
            }
            const answer = await fetch(`/api/v1/remotes/${encodeURIComponent(place)}/firewall/ports`).then(v => v.json()).catch(() => ({}));
            if (place === this.m.places[0].text) {
                this.ports_busy = Array.isArray(answer.items) ? answer.items.map(v => v.port) : [];
            }
        },
        image_change: async function () {
            const model = this.m;
            if (model.type !== 'docker') {
                return;
            }
            const line = docker_run_parse(model.image);
            if (line !== null) {
                this.docker_run_take(line);
            }
            this.detected_port = null;
            if (model.image === '') {
                return;
            }
            const image = model.image;
            // The image is asked about on the first machine it may run on; a tag is asked of
            // any online machine carrying it, and nothing named of any machine that is online
            const first = model.places[0].text;
            const where = (first === '') ? '' : `&remote=${encodeURIComponent(first)}`;
            const answer = await control_call(`/api/v1/image-ports?image=${encodeURIComponent(image)}${where}`, 'GET').catch(() => ({ports: []}));
            if ((image === this.m.image) && (answer.ports.length > 0)) {
                this.detected_port = answer.ports[0];
                // A new service takes the port the image names, unless one was typed
                if (this.creating && (this.m.port === '')) {
                    this.m.port = String(answer.ports[0]);
                }
            }
        },
        // One copy is the shape almost everything has. Asking for more is deliberate, and
        // saying no again puts the pool away rather than leaving numbers behind in the file.
        pool_set: function (on) {
            if (on === false) {
                for (const name of ['min', 'max', 'warmup_queue', 'warmup_wait', 'scale_down_after']) {
                    this.m[name] = '';
                }
                this.m.autoscale = false;
                return;
            }
            if (parseInt(this.m.max, 10) > 1) {
                return;
            }
            this.m.max = '3';
        },
        idle_set: function (text) {
            this.m.never_stop = false;
            this.m.stop_after_idle = text;
        },
        row_add: function (rows, row) {
            rows.push(Object.assign({key: Math.random()}, row));
        },
        row_drop: function (rows, row) {
            rows.splice(rows.indexOf(row), 1);
        },
        // One more machine its port is brought to, as a socket file named after it: the first
        // machine online it is on nowhere yet, not the one it runs on; else this host, where
        // serviceman runs (null); else a machine whose agent is away now
        target_add: function () {
            const machine = machine_of(this.m);
            const taken = this.m.brought.targets.map(v => v.remote);
            const free = this.remotes.filter(v => (v.name !== machine) && (taken.includes(v.name) === false));
            const online = free.find(v => v.phase === 'online');
            let remote = null;
            if (online !== undefined) {
                remote = online.name;
            }
            else if (taken.includes(null) && (free.length > 0)) {
                remote = free[0].name;
            }
            this.row_add(this.m.brought.targets, {remote, kind: 'socket', socket: '', port: '', original: null});
        },
        click_another_machine: function () {
            this.target_add();
        },
        // The program as its card that brings its port over sees it (brought_said)
        program_of: function (model) {
            const tied = (this.tied === undefined) ? [] : this.tied.map(v => v.label);
            const labels = (this.forward_labels === undefined) ? [] : this.forward_labels.filter(v => tied.includes(v) === false);
            return {name: model.name, machine: machine_of(model), port: model.port, remotes: this.remotes, tried: this.tried, labels};
        },
        // The forwards that are part of the service, as this save writes them, or null when it
        // leaves them as they are
        forwards_written: function (model) {
            if ((model.type !== 'shell') || (this.brought_open !== true)) {
                return null;
            }
            return forwards_from_brought(model.brought, this.program_of(model));
        },
        // What stands in the box of a variable kept for it: how long its value is, never the value
        env_kept_says: function (row) {
            return `${plural_words(row.length, 'character', 'characters')} kept`;
        },
        // What is wrong in one row of secrets, by the box it is wrong in. A name the door would
        // refuse is said at once; a row half filled in waits for Save, which then sends nothing:
        // a value with no name would be dropped unsaid, and a name with no value keeps nothing.
        secret_said: function (row) {
            const filled = (row.value !== '') || (row.copy_from !== '');
            const out = {name: secret_name_said(row.name), value: ''};
            if (this.tried && (row.name === '') && filled) {
                out.name = 'A secret needs a name: one has a value and no name.';
            }
            if (this.tried && (row.name !== '') && (filled === false) && (row.kept === false)) {
                out.value = 'A new secret needs a value: type one, or take the row away.';
            }
            return out;
        },
        // The problems in what is changed, or in any card while making one
        problems_here: function () {
            if (this.creating) {
                return Object.keys(this.problems);
            }
            const parts = this.kind_changing ? SECTIONS.filter(v => v.kinds.includes(this.m.type)).map(v => v.id) : this.changed_ids;
            const fields = [].concat(...parts.map(v => SECTION_PROBLEMS[v] || []));
            return Object.keys(this.problems).filter(v => fields.includes(v));
        },
        create: async function () {
            this.tried = true;
            if (this.problem_count > 0) {
                // Something is shown where it can be fixed: the step that asks it, or the whole
                // form for what no step shows
                if (this.simple) {
                    const keys = Object.keys(this.problems);
                    const found = this.steps.findIndex(v => (STEP_PROBLEMS[v.key] || []).some(vv => keys.includes(vv)));
                    if (found === -1) {
                        this.all_settings();
                    }
                    else {
                        this.mode = 'steps';
                        this.step = found;
                    }
                }
                return;
            }
            const model = this.model_now();
            const sent = model.image_folder ? image_folder_app(model) : this.app_files;
            if (((model.type === 'shell') || model.compose || model.image_folder) && (sent !== null)) {
                try {
                    model.cwd = await this.files_send(model.cwd, sent);
                }
                catch (error) {
                    this.busy = false;
                    this.report(error.message, true);
                    return;
                }
            }
            const ok = await this.write('POST', '/api/v1/services', model, this.forwards_written(model));
            if (ok) {
                this.$emit('saved', model.name);
                this.$emit('close');
            }
        },
        // The app's files, into a new folder on its machine through the File Manager's API, as
        // one tar with their modes; what comes back is the folder as the machine names it
        files_send: function (folder, app) {
            const place = this.m.places[0].text;
            this.busy = true;
            this.files_copy = {title: `${app.label} to ${place}`, state: 'waiting', files: app.files, files_done: 0, failed: 0, bytes: null, bytes_done: 0, samples: [], left_ms: null, now: null, note: 'reading the files…', note_bad: false};
            return app_files_send(app, place, folder, v => this.report(v, false), this.files_copy);
        },
        // Save: every change written at once. One that is to be put right first is shown and writes
        // nothing; one that is refused stays typed, and the bar says why. With restart, the service is
        // restarted once the save landed, to run what was saved.
        save: async function (restart) {
            this.tried = true;
            if (this.foot_problem !== '') {
                await this.$nextTick();
                this.report(this.wrong_show() ? '' : this.foot_problem, true);
                return;
            }
            const {beside} = this;
            this.saving = restart ? 'restart' : 'later';
            this.report('', false);
            try {
                if ((this.own_changes.length > 0) && ((await this.changes_write()) === false)) {
                    return;
                }
                const refused = (beside === null) ? '' : await beside.save(this.model.name);
                if (refused !== '') {
                    this.report(refused, true);
                    return;
                }

                // What was typed meanwhile is the next change, in the card beside these too, which
                // has told by the next tick
                await this.$nextTick();
                this.tried = false;
                if (this.foot_changes.length === 0) {
                    this.settle();
                    this.saved_say(restart ? 'Saved, restarting' : 'Saved');
                }
                if (restart) {
                    this.$emit('restart');
                }
            }
            finally {
                this.saving = '';
            }
        },
        // Said, and taken away again: it stands over what is under it
        saved_say: function (text) {
            clearTimeout(this.saved_timer);
            this.saved_says = text;
            this.saved_timer = setTimeout(() => (this.saved_says = ''), SAVED_MS);
        },
        // The first field that is to be put right, in view and with the cursor in it; false for none
        // that says so
        wrong_show: function () {
            const found = this.$el.querySelector('.svc-set .wrong');
            if (found === null) {
                return false;
            }
            found.scrollIntoView({block: 'center'});
            (found.matches('input, select, textarea') ? found : found.querySelector('input, textarea')).focus({preventScroll: true});
            return true;
        },
        // The bar comes with the first letter typed and grows with what is changed, and may come over the
        // very field, or the value under its name: the row goes above it whole
        bar_clear: async function () {
            const bar = this.$el.querySelector('.svc-set-bar');
            if (bar === null) {
                return;
            }
            const {height, top} = bar.getBoundingClientRect();
            this.bar_height = Math.max(this.bar_height, Math.round(height));
            await this.$nextTick();
            const field = this.$el.querySelector('.svc-set-cards :focus');
            const kept = (field === null) ? null : (field.closest('[data-row]') || field);
            if ((kept !== null) && (kept.getBoundingClientRect().bottom > top)) {
                kept.scrollIntoView({block: 'nearest'});
            }
        },
        // A program's command typed: its lines are kept as they are written, as
        // serviceman.json keeps them; written back the way it was saved, it is the saved one
        cmd_text: function (text) {
            this.cmd.text = text;
            this.cmd_write();
        },
        cmd_write: function () {
            const before = this.cmd_before;
            const joined = service_command_join(this.cmd.text.split('\n'));
            const same = (joined === service_command_join(before.lines));
            this.m.command = same ? this.model.command : joined;
        },
        // The service written as its fields have it, and the page set to what is saved now. Whether all
        // of it was: where a secret was not, that one alone is a change still. A new name is told
        // before it is sent: the status may have it before the answer is here.
        changes_write: async function () {
            const sent = model_copy(this.m);
            const model = model_copy(sent);
            const from = this.model.name;
            const is_renamed = (model.name !== from);
            const half_before = this.half;
            if (is_renamed) {
                this.$emit('renaming', {from, to: model.name});
            }
            this.half = '';
            const ok = await this.write('PUT', `/api/v1/services/${encodeURIComponent(from)}`, model, this.forwards_written(model));
            if ((ok === false) && (this.half === '')) {
                this.half = half_before;
                if (is_renamed) {
                    this.$emit('renaming', null);
                }
                return false;
            }
            const {secrets, env_kept} = this.model;
            this.draft = model_typed(model, sent, this.draft);
            this.model = ok ? model : Object.assign(model, {secrets: rows_kept(model.secrets, secrets), env_kept: rows_kept(model.env_kept, env_kept)});
            if (ok) {
                this.$emit('saved', model.name);
            }
            return ok;
        },
        // Sends the service and its secrets, and the forwards that are part of it when the save
        // writes them (null leaves them as they are). A save whose answer never came back is
        // looked for in what serviceman knows, since it may have landed anyway.
        write: async function (method, url, model, forwards) {
            this.busy = true;
            this.report('', false);
            try {
                const body = (forwards === null) ? {service: this.entry_of(model)} : {service: this.entry_of(model), forwards};
                const answer = await fetch(url, {method, body: JSON.stringify(body)});
                const outcome = await answer.json();
                if (answer.ok === false) {
                    this.report(outcome.error, true);
                    if (method === 'POST') {
                        this.refused = outcome.error;
                    }
                    return false;
                }
                this.refused = '';
                // The secrets are not part of the config, so they are written after it — and
                // under the name the service has now, which may be the name it just got. One the
                // door does not take is said in the door's words and nothing closes: its row
                // stays as it was typed, while the service itself is saved.
                const secrets_gone = rows_gone(this.model.secrets, model.secrets);
                const env_gone = rows_gone(this.model.env_kept, model.env_kept);
                const refused = await secret_rows_write(model.name, model.secrets, secrets_gone) || await secret_rows_write(model.name, model.env_kept, env_gone, true);
                if (refused !== null) {
                    this.half = model.name;
                    this.report(`${refused} — ${(method === 'POST') ? `${model.name} itself is made` : 'the rest is saved'}`, true);
                    return false;
                }
                return true;
            }
            catch {
                this.report('the answer never came back — checking whether it landed…', false);
                const landed = await settled(async () => (await state_read()).services.some(v => v.name === model.name));
                if (landed === false) {
                    this.report('serviceman is not answering', true);
                }
                return landed;
            }
            finally {
                this.busy = false;
            }
        },
        remove: async function () {
            this.busy = true;
            this.report('', false);
            try {
                const answer = await fetch(`/api/v1/services/${encodeURIComponent(this.original.name)}`, {method: 'DELETE'});
                const outcome = await answer.json();
                if (answer.ok === false) {
                    this.removing = false;
                    this.report(outcome.error, true);
                    return;
                }
                this.$emit('saved', null);
            }
            catch {
                this.report('the answer never came back — checking whether it landed…', false);
                const name = this.original.name;
                const gone = await settled(async () => (await state_read()).services.some(v => v.name === name) === false);
                if (gone === false) {
                    this.report('serviceman is not answering', true);
                    return;
                }
                this.$emit('saved', null);
            }
            finally {
                this.busy = false;
            }
        },
        // The file opens at the foot of a long page, so it is brought into view with it
        json_toggle: function () {
            this.json_open = (this.json_open === false);
            if (this.json_open === false) {
                return;
            }
            this.$nextTick(() => this.$refs.json.scrollIntoView({block: 'nearest', behavior: 'smooth'}));
        },
        report: function (note, bad) {
            this.note = note;
            this.bad = bad;
        },
        // What is kept for it out of the config, {secrets, env_kept}, a row each by name alone; null
        // when it could not be read, and why. The library to copy a value from comes with it.
        kept_read: async function () {
            let loaded;

            this.secrets_trouble = '';
            try {
                loaded = await control_call('/api/v1/secrets', 'GET');
            }
            catch (error) {
                this.secrets_trouble = `The secrets could not be read: ${error.message}`;
                return null;
            }
            this.library = loaded.global.map(v => v.name);
            if ((this.original === null) && (this.source !== undefined) && (this.source !== null)) {
                this.source_secret_count = loaded.services.filter(v => v.service === this.source.name).length;
                this.source_env_names = loaded.env.filter(v => v.service === this.source.name).map(v => v.name);
            }
            const name = (this.original === null) ? '' : this.original.name;
            return {secrets: rows_from_kept(loaded.services, name), env_kept: rows_from_kept(loaded.env, name)};
        },
        // ...put among the rest, in what is saved and in what is typed over it
        secrets_read: async function () {
            const kept = await this.kept_read();
            if (kept === null) {
                return;
            }
            for (const model of [this.model, this.draft].filter(v => (v !== null))) {
                model.secrets.push(...kept.secrets.map(v => Object.assign({}, v)));
                model.env_kept.push(...kept.env_kept.map(v => Object.assign({}, v)));
            }
        },
    },
    created: async function () {
        // A new container or program runs on the machine it was added from, or the first there
        // is, until somebody says otherwise; a form with no machine to offer leaves the place
        // empty and says so. A service being edited keeps what it has — an empty place is "this
        // host" for something already running — and so does anything made as already running.
        if (this.creating && (this.model.places[0].text === '') && (this.places.length > 0) && (this.model.type !== 'external')) {
            this.model.places[0].text = this.place_default;
            this.place_given = this.place_default;
        }
        await this.secrets_read();
        if (this.creating === false) {
            this.cards_lay();
            await this.$nextTick();
            this.start_take();
        }
    },
};

// A size in the unit it reads best in, for a machine's free memory: 3 GB, 512 MB
// A model as a copy of its own, rows and all, for a card to change without touching the page
function model_copy(model)
{
    return JSON.parse(JSON.stringify(model));
}

// The fields once what they had is saved, or read again: what is saved now, and what was typed over
// it since as it is typed
//
//     saved    what is saved now
//     was      what the fields had when it was sent, or what was saved before
//     typed    what the fields have
function model_typed(saved, was, typed)
{
    const out = model_copy(saved);
    for (const name of Object.keys(out).filter(v => (field_text(typed, v) !== field_text(was, v)))) {
        out[name] = typed[name];
    }
    return out;
}

// A service as its Settings have it: its entry in the config, and the config's forwards that are
// part of it. A row has the same key each time it is read, so it stands still on the page; a port
// brought to other machines that is the one it listens on follows that one
function model_from(entry, defaults, tied)
{
    const out = form_from_service(entry, defaults);
    out.brought = brought_from_forwards((tied === undefined) ? [] : tied);
    if (out.brought.port === out.port) {
        out.brought.port = '';
    }
    for (const [name, field] of [['env', 'name'], ['hosts', 'text'], ['places', 'text'], ['volumes', 'target']]) {
        for (const [i, row] of out[name].entries()) {
            row.key = `${i} ${row[field]}`;
        }
    }
    return out;
}

// What is kept for a service out of the config, a row each by name and length
function rows_from_kept(list, service)
{
    return list.filter(v => (v.service === service)).map(v => ({key: `kept ${v.name}`, name: v.name, value: '', copy_from: '', kept: true, length: v.length}));
}

// Of the rows typed for what is kept out of the config, those that are kept by now, as they were
// before: what is typed over one, and one that is new or taken away, is a change still
function rows_kept(rows, before)
{
    const now = rows.filter(v => v.kept).map(v => Object.assign({}, v, {value: '', copy_from: ''}));
    return now.concat(before.filter(v => now.every(vv => (vv.name !== v.name))));
}

// What was kept under a name that none of the rows has
function rows_gone(before, rows)
{
    return before.filter(v => rows.every(vv => (vv.name !== v.name)));
}

// A command as its field edits it: the lines it is written in
function cmd_from(command)
{
    return {text: service_command_lines(command).lines.join('\n')};
}

// The port that is brought to other machines, and where from
function brought_place(model)
{
    return `${model.brought.port || model.port} on ${machine_of(model)}`;
}

// Whether a field has something of its own; what an app folder is always set up with is nobody's
function is_field_set(model, field, blank)
{
    return (field_text(model, field) !== field_text(blank, field)) && ((field !== 'install') || (model.install !== app_setup_line));
}

// How a service starts: a program with no port is visited by nobody, and starts with serviceman
function start_of(model)
{
    return ((model.type === 'shell') && (model.port === '')) ? 'always' : model.start;
}

// A field of the model as text, to tell a change by: of rows, those that have something in them,
// without what the page alone knows of them
function field_text(model, name)
{
    const value = model[name];
    if (name === 'brought') {
        return JSON.stringify([value.port, value.targets.map(row_text), value.kept]);
    }
    if (['env', 'env_kept', 'hosts', 'places', 'volumes', 'secrets'].includes(name)) {
        return JSON.stringify(value.filter(v => (is_row_empty(v) === false)).map(row_text));
    }
    return JSON.stringify(value);
}

// A row without its key, and without the forward it was read from
function row_text(row)
{
    return JSON.stringify(Object.assign({}, row, {key: undefined, original: undefined}));
}

function is_row_empty(row)
{
    return ['name', 'value', 'text', 'source', 'target', 'copy_from'].every(v => ((row[v] === undefined) || (row[v] === '')));
}

// The folder New service, Docker image, sends to its machine, as app_files_send takes a folder
// picked; who may read its files is the machine's own default, as for every file sent there
function image_folder_app(model)
{
    const mtime_s = Math.floor(Date.now()/1000);
    const entries = compose_from_image(model).map(v => (v.dir === true) ? {name: v.path, dir: true, mtime_s} : {name: v.path, dir: false, mtime_s, mode: 0o644, bytes: async () => new TextEncoder().encode(v.text)});
    return {label: `${model.name}'s folder`, top: '', entries, files: entries.filter(v => v.dir === false).length};
}

// The port inside the compose file of a folder or a zip picked publishes, null for none
async function compose_port_read(read)
{
    const entry = read.entries.find(v => v.name === `${read.top}${read.compose}`);
    return compose_port_said(await new Blob([await entry.bytes()]).text());
}

// "registry.example.com:5000/team/grafana:latest" -> "grafana"
// The name an app folder gives itself: /home/user/appdir/ is appdir
function name_from_folder(folder)
{
    const tail = folder.replace(/\/+$/, '').split('/').pop();
    return tail.toLowerCase().replace(/[^a-z0-9_-]+/g, '-').replace(/^[^a-z0-9]+/, '');
}

function name_from_image(image)
{
    const tail = image.split('/').pop();
    const bare = tail.split(':')[0];
    return bare.toLowerCase().replace(/[^a-z0-9_-]+/g, '-').replace(/^[^a-z0-9]+/, '');
}

// The first name not taken yet: grafana, grafana-2, grafana-3, ...
function name_free(name, names)
{
    if ((name === '') || (names.includes(name) === false)) {
        return name;
    }
    for (let i = 2; ; i++) {
        if (names.includes(`${name}-${i}`) === false) {
            return `${name}-${i}`;
        }
    }
}

// The raw config service -> what the fields show; null -> a blank docker form
// `remote` is one machine, `remotes` a list of them; both mean the same thing here
function remotes_of(service)
{
    if (Array.isArray(service.remotes)) {
        return service.remotes;
    }
    return (service.remote === undefined) ? [] : [service.remote];
}

// The one machine a program of the form runs on, or null for none, a list or a tag: its port
// is brought over from there
function machine_of(model)
{
    const places = model.places.map(v => v.text).filter(v => v !== '');
    return ((places.length === 1) && (places[0].startsWith('#') === false)) ? places[0] : null;
}

// `defaults` is the config's own: what a service says nothing of is as they have it
function form_from_service(service, defaults)
{
    const given = policy_from_defaults(defaults);
    const out = {
        name: '',
        title: '',
        type: 'docker',
        places: [],
        hosts: [],
        strip_prefix: false,
        redirect: '',
        // The wall it stands behind at every address, or '' for none
        auth: '',
        image: '',
        port: '',
        network: '',
        init: true,
        // A docker service kept as a folder, cwd, with its compose file
        compose: false,
        // A new docker image written as such a folder on its machine (image_folder), set only
        // in what Create makes
        image_folder: false,
        cwd: '',
        env: [],
        // The variables kept for it out of the config, by name (secrets_read)
        env_kept: [],
        volumes: [],
        upstream: '',
        socket: '',
        folder: '',
        github: '',
        command: '',
        // The program and its arguments, given in the config with no shell between: shown, and
        // changed there
        argv: '',
        user: '',
        // What of its machine a program in an image is given: ['/dev/kvm']
        devices: [],
        secrets: [],
        start_tries: '',
        install: '',
        update: '',
        stop: '',
        uninstall: '',
        start: given.start,
        restart: given.restart,
        stop_after_idle: '',
        never_stop: (given.stop_after_idle === false),
        start_timeout: '',
        stop_timeout: '',
        request_timeout: '',
        never_request_timeout: (given.request_timeout === false),
        min: '',
        max: '',
        concurrency: '',
        warmup_queue: '',
        warmup_wait: '',
        scale_down_after: '',
        prepull: true,
        autoscale: false,
        busy_up: '',
        up_for: '',
        busy_down: '',
        down_for: '',
        cool_down: '',
        // The forwards that are part of it, as its card holds them (brought_from_forwards)
        brought: {port: '', targets: [], kept: []},
    };
    if (service === null) {
        out.hosts.push({key: Math.random(), text: ''});
        out.places.push({key: Math.random(), text: ''});
        return out;
    }
    const publish = service.publish || {};
    out.name = service.name || '';
    out.title = service.title || '';
    out.type = service.type || 'docker';
    for (const name of remotes_of(service)) {
        out.places.push({key: Math.random(), text: name});
    }
    if (out.places.length === 0) {
        out.places.push({key: Math.random(), text: ''});
    }
    for (const text of (publish.hosts || ((publish.host === undefined) ? [] : [publish.host]))) {
        out.hosts.push({key: Math.random(), text});
    }
    if (out.hosts.length === 0) {
        out.hosts.push({key: Math.random(), text: ''});
    }
    out.strip_prefix = publish.strip_prefix === true;
    out.redirect = service.redirect || '';
    out.auth = ((service.auth === undefined) || (service.auth === null)) ? '' : service.auth;
    out.image = service.image || '';
    out.port = (publish.port === undefined) ? '' : String(publish.port);
    out.network = service.network || '';
    out.init = service.init !== false;
    for (const name of Object.keys(service.env || {})) {
        out.env.push({key: Math.random(), name, value: String(service.env[name])});
    }
    for (const volume of (service.volumes || [])) {
        out.volumes.push(Object.assign({key: Math.random()}, volume_row(volume)));
    }
    out.upstream = service.upstream || '';
    out.socket = service.socket || '';
    out.folder = service.folder || '';
    out.github = service.github || '';
    out.command = service.command || '';
    out.argv = Array.isArray(service.argv) ? service.argv.join(' ') : '';
    out.cwd = service.cwd || '';
    out.compose = (service.type === 'docker') && (typeof service.cwd === 'string');
    out.user = service.user || '';
    out.devices = (service.devices || []).slice();
    const life = service.lifecycle || {};
    out.install = life.install || '';
    out.update = life.update || '';
    out.stop = life.stop || '';
    out.uninstall = life.uninstall || '';
    const policy = service.policy || {};
    out.start = policy.start || given.start;
    out.restart = policy.restart || given.restart;
    if (policy.stop_after_idle !== undefined) {
        out.never_stop = policy.stop_after_idle === false;
        out.stop_after_idle = out.never_stop ? '' : String(policy.stop_after_idle);
    }
    out.start_timeout = (policy.start_timeout === undefined) ? '' : String(policy.start_timeout);
    out.stop_timeout = (policy.stop_timeout === undefined) ? '' : String(policy.stop_timeout);
    out.start_tries = (policy.start_tries === undefined) ? '' : String(policy.start_tries);
    if (policy.request_timeout !== undefined) {
        out.never_request_timeout = policy.request_timeout === false;
        out.request_timeout = out.never_request_timeout ? '' : String(policy.request_timeout);
    }
    const instances = policy.instances || {};
    out.min = (instances.min === undefined) ? '' : String(instances.min);
    out.max = (instances.max === undefined) ? '' : String(instances.max);
    out.concurrency = ((policy.concurrency === undefined) || (policy.concurrency === false)) ? '' : String(policy.concurrency);
    const warmup = policy.warmup || {};
    out.warmup_queue = (warmup.queue === undefined) ? '' : String(warmup.queue);
    out.warmup_wait = (warmup.wait === undefined) ? '' : String(warmup.wait);
    out.scale_down_after = (policy.scale_down_after === undefined) ? '' : String(policy.scale_down_after);
    out.prepull = policy.prepull !== false;
    const autoscale = policy.autoscale;
    out.autoscale = (autoscale !== undefined) && (autoscale !== null) && (autoscale !== false);
    if (out.autoscale) {
        out.busy_up = (autoscale.busy_up === undefined) ? '' : String(autoscale.busy_up);
        out.busy_down = (autoscale.busy_down === undefined) ? '' : String(autoscale.busy_down);
        out.up_for = (autoscale.up_for === undefined) ? '' : String(autoscale.up_for);
        out.down_for = (autoscale.down_for === undefined) ? '' : String(autoscale.down_for);
        out.cool_down = (autoscale.cool_down === undefined) ? '' : String(autoscale.cool_down);
    }
    return out;
}

// "src:tgt", "src:tgt:ro" or the object form -> one storage line of the form
function volume_row(volume)
{
    if (typeof volume !== 'string') {
        return {source: volume.source || '', target: volume.target || '', readonly: volume.readonly === true};
    }
    const parts = volume.split(':');
    const readonly = (parts[parts.length - 1] === 'ro');
    if (readonly) {
        parts.pop();
    }
    const target = (parts.length > 1) ? parts.pop() : '';
    return {source: parts.join(':'), target, readonly};
}

// Where the service answers, in the one place the config keeps it
function publish_from_model(model)
{
    const out = {};
    const hosts = model.hosts.map(v => v.text).filter(v => v !== '');
    if (hosts.length === 1) {
        out.host = hosts[0];
    }
    if (hosts.length > 1) {
        out.hosts = hosts;
    }
    if (model.type === 'docker') {
        out.port = number_or_text(model.port);
    }
    if ((model.type === 'shell') && (model.port !== '')) {
        out.port = number_or_text(model.port);
    }
    // The path comes off only where there is one; with no path the word would be noise
    if (model.strip_prefix && hosts.some(v => v.includes('/'))) {
        out.strip_prefix = true;
    }
    return out;
}

// The policy of a service that says nothing itself: the config's `defaults`, over serviceman's own
function policy_from_defaults(defaults)
{
    return Object.assign({}, POLICY_DEFAULTS, defaults);
}

// A time of the policy that may be never, as the file has it: undefined where the default says
// the same. An empty box is the default, and serviceman's own where that is never.
function time_from_box(text, never, given, own)
{
    if (never) {
        return (given === false) ? undefined : false;
    }
    if (text === '') {
        return (given === false) ? own : undefined;
    }
    return text;
}

// The fields -> the config file shape; only what the user filled lands in the file, and what
// differs from the config's `defaults`
function json_from_service(model, defaults)
{
    const out = {name: model.name};
    if (model.title !== '') {
        out.title = model.title;
    }
    out.type = model.type;
    const places = model.places.map(v => v.text).filter(v => v !== '');
    if (((model.type === 'docker') || (model.type === 'shell')) && (places.length > 0)) {
        // One machine reads better as "remote"; a list of them is a list
        out[(places.length === 1) ? 'remote' : 'remotes'] = (places.length === 1) ? places[0] : places;
    }
    out.publish = publish_from_model(model);
    if ((model.redirect !== '') && ((model.type === 'docker') || (model.type === 'shell'))) {
        out.redirect = model.redirect;
    }
    if (model.auth !== '') {
        out.auth = model.auth;
    }
    if ((model.type === 'docker') && (model.compose || model.image_folder)) {
        // Kept as a folder: its compose file says what runs, and with what
        out.cwd = model.cwd;
    }
    else if (model.type === 'docker') {
        out.image = model.image;
        const env = {};
        for (const row of model.env) {
            if (row.name !== '') {
                env[row.name] = row.value;
            }
        }
        if (Object.keys(env).length > 0) {
            out.env = env;
        }
        const volumes = model.volumes.filter(v => (v.source !== '') || (v.target !== '')).map(volume_text);
        if (volumes.length > 0) {
            out.volumes = volumes;
        }
        if (model.network !== '') {
            out.network = model.network;
        }
        if (model.init === false) {
            out.init = false;
        }
    }
    if (model.type === 'shell') {
        out.command = model.command;
        const volumes = model.volumes.filter(v => (v.source !== '') || (v.target !== '')).map(volume_text);
        if (volumes.length > 0) {
            out.volumes = volumes;
        }
        if (model.image !== '') {
            out.image = model.image;
        }
        if ((model.image !== '') && (model.user !== '')) {
            out.user = model.user;
        }
        if ((model.image !== '') && (model.devices.length > 0)) {
            out.devices = model.devices.slice();
        }
        const lifecycle = {};
        for (const step of ['install', 'update', 'stop', 'uninstall']) {
            if (model[step] !== '') {
                lifecycle[step] = model[step];
            }
        }
        if (Object.keys(lifecycle).length > 0) {
            out.lifecycle = lifecycle;
        }
        if (model.cwd !== '') {
            out.cwd = model.cwd;
        }
        const env = {};
        for (const row of model.env) {
            if (row.name !== '') {
                env[row.name] = row.value;
            }
        }
        if (Object.keys(env).length > 0) {
            out.env = env;
        }
    }
    if (model.type === 'external') {
        if (places.length > 0) {
            out.remote = places[0];
        }
        if (model.socket !== '') {
            out.socket = model.socket;
            return out;
        }
        out.upstream = model.upstream;
        return out;
    }
    if (model.type === 'files') {
        if (model.folder !== '') {
            out.folder = model.folder;
        }
        else if (model.github !== '') {
            const given = github_address_parse(model.github);
            out.github = (given === null) ? model.github : given.address;
        }
        return out;
    }
    const policy = {};
    const given = policy_from_defaults(defaults);
    const start = ((model.type === 'shell') && (model.port === '')) ? 'always' : model.start;
    if (start !== given.start) {
        policy.start = start;
    }
    if (model.restart !== given.restart) {
        policy.restart = model.restart;
    }
    const idle = time_from_box(model.stop_after_idle, model.never_stop, given.stop_after_idle, POLICY_DEFAULTS.stop_after_idle);
    if ((model.start !== 'always') && (idle !== undefined)) {
        policy.stop_after_idle = idle;
    }
    if (model.stop_timeout !== '') {
        policy.stop_timeout = model.stop_timeout;
    }
    if (model.start_timeout !== '') {
        policy.start_timeout = model.start_timeout;
    }
    if (model.start_tries !== '') {
        policy.start_tries = number_or_text(model.start_tries);
    }
    const wait = time_from_box(model.request_timeout, model.never_request_timeout, given.request_timeout, POLICY_DEFAULTS.request_timeout);
    if (wait !== undefined) {
        policy.request_timeout = wait;
    }
    if (model.type === 'docker') {
        const instances = {};
        if (model.min !== '') {
            instances.min = number_or_text(model.min);
        }
        if (model.max !== '') {
            instances.max = number_or_text(model.max);
        }
        if (Object.keys(instances).length > 0) {
            policy.instances = instances;
        }
        if (model.concurrency !== '') {
            policy.concurrency = number_or_text(model.concurrency);
        }
        const warmup = {};
        if (model.warmup_queue !== '') {
            warmup.queue = number_or_text(model.warmup_queue);
        }
        if (model.warmup_wait !== '') {
            warmup.wait = model.warmup_wait;
        }
        if (Object.keys(warmup).length > 0) {
            policy.warmup = warmup;
        }
        if (model.scale_down_after !== '') {
            policy.scale_down_after = model.scale_down_after;
        }
        if (model.prepull === false) {
            policy.prepull = false;
        }
        if (model.autoscale && (model.concurrency !== '')) {
            // Only what was filled in; the rest is serviceman's default, and stays that way
            const autoscale = {};
            for (const name of ['busy_up', 'busy_down']) {
                if (model[name] !== '') {
                    // A share is 0.7, not 7 — a whole-number reader would keep it as text
                    const share = Number(model[name]);
                    autoscale[name] = Number.isFinite(share) ? share : model[name];
                }
            }
            for (const name of ['up_for', 'down_for', 'cool_down']) {
                if (model[name] !== '') {
                    autoscale[name] = model[name];
                }
            }
            policy.autoscale = autoscale;
        }
    }
    if (Object.keys(policy).length > 0) {
        out.policy = policy;
    }
    return out;
}

// One storage line of the form -> the "src:tgt" or "src:tgt:ro" text of the config
function volume_text(row)
{
    return `${row.source}:${row.target}${row.readonly ? ':ro' : ''}`;
}

// A number lands as a number; anything else stays as typed for the validator to name
// "1 path", "2 paths" — the form says how much of itself was filled in for you
function plural_words(count, one, many)
{
    return `${count} ${(count === 1) ? one : many}`;
}

function number_or_text(text)
{
    return /^\d+$/.test(text) ? parseInt(text, 10) : text;
}

export default service_form;
