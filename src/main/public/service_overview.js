import apps_wall from './apps_wall.js';
import machine_facts from './machine_facts.js';
import page_under from './page_under.js';
import service_doors from './service_doors.js';
import service_form from './service_form.js';
import service_machine_of from './service_machine_of.js';
import service_uptime from './service_uptime.js';
import service_variables from './service_variables.js';
import service_version from './service_version.js';
import share_level from './share_level.js';
import unread_note from './unread_note.js';

// A service's Overview, all it is on one screen: in one card what runs, where, in which folder, at
// which addresses and when (service_form), in the other what it is given, its variables, its
// folders and its databases (service_variables). A row each, changed in its place by its pencil.
// Under the first, for what serviceman runs, when it ran (service_uptime). What it prints is on
// its Logs.
//
//     view         the service, as the status has it, and state, the whole status
//     entry        the same, as the config has it, null until it is read; trouble, why it could
//                  not be, or ''; entry_key, another each time it is read
//     tied         the config's forwards that are part of it; forward_labels, every forward's label
//     walls        the walls there are (walls_of)
//     start        what the page asked for, {id}: a row to open, or 'remove' (service_form)
//     stands       how it stands: up, stopped, asleep, failed, away or served
//     github_at    the repository its files are from, or ''
//     busy         something is on its way with it, and it takes no new version
//
// Emits: again, its entry to be read again; asked, start was taken up; door(key); files, its Files
// asked for; github, its files taken anew from there; given, what it is given was saved;
// move(machine); new_database; remote(name); restart(view), this one's, though the page walked to
// another while its save was on its way; saved(name), one of the first card's rows;
// version(event), a new version picked; walls
const service_overview = {
    template: `
<article id="detail" class="list one-cards">
    <section v-if="(entry === null)" class="card one-card one-card-wait"><unread-note v-if="(trouble !== '')" :trouble="trouble" @again="$emit('again')"/></section>
    <service-form v-else :key="('form-' + view.name + '-' + entry_key)" :remotes="state.remotes" :names="state.services.map(v => v.name)" :walls="walls" :wall_every="apps_wall(state)" :original="entry" :defaults="state.defaults" :port="state.listen.port" :redir="view.redir" :tied="tied" :forward_labels="forward_labels" :start="start" :stands="stands" :runs_in="view.folder" :locked="(typed === 'variables')" @asked="start_asked" @changed="typed_set('form', $event)" @move="$emit('move', $event)" @restart="$emit('restart', view)" @saved="$emit('saved', $event)" @walls="$emit('walls')">
        <template #head>
            <button v-if="(github_at !== '')" type="button" class="link" :disabled="busy" :title="('What is at ' + github_at + ' now, in place of what ' + view.name + ' has')" @click="$emit('github')">{{ busy ? 'Updating…' : 'Update from GitHub' }}</button>
            <button v-else-if="takes_version" type="button" class="link" :aria-expanded="is_versioned" :disabled="busy" @click="is_versioned = (is_versioned === false)">New version…</button>
        </template>
        <template #under_head><service-version v-if="(is_versioned && takes_version)" :view="view" :busy="busy" @cancel="is_versioned = false" @picked="version_picked"/></template>
        <template v-if="(machine !== null)" #where>
            <button type="button" class="link" @click="$emit('remote', machine.name)">{{ machine.name }}</button>
            <span v-if="(others !== '')" class="muted"> or {{ others }}</span>
            <span v-if="(machine.phase !== 'online')" class="bad"> · offline</span>
            <span v-for="item of machine_load" :key="item.label" :class="item.tone" :title="(machine.name + ', the whole machine')"> · {{ item.text }}</span>
        </template>
        <template #address><service-doors :view="view" :state="state" @door="$emit('door', $event)"/></template>
        <template #also><button type="button" class="link" title="A name a machine's door answers for it, echo.example.com, beside its own address on serviceman" @click="click_address">+ Public address</button></template>
    </service-form>
    <service-uptime v-if="((entry !== null) && is_run)" :key="('uptime-' + view.name)" :view="view"/>
    <service-variables v-if="((entry !== null) && is_given)" :key="('variables-' + view.name)" :view="view" :entry="entry" :stands="stands" :locked="(typed === 'form')" @changed="typed_set('variables', $event)" @files="$emit('files')" @new_database="$emit('new_database')" @restart="$emit('restart', view)" @saved="$emit('given')"/>
</article>
`,
    components: {'service-doors': service_doors, 'service-form': service_form, 'service-uptime': service_uptime, 'service-variables': service_variables, 'service-version': service_version, 'unread-note': unread_note},
    props: {
        view: {type: Object, required: true},
        state: {type: Object, required: true},
        entry: {type: Object, default: null},
        trouble: {type: String, default: ''},
        entry_key: {type: Number, required: true},
        tied: {type: Array, required: true},
        forward_labels: {type: Array, required: true},
        walls: {type: Array, required: true},
        start: {type: Object, default: null},
        stands: {type: String, required: true},
        github_at: {type: String, default: ''},
        busy: {type: Boolean, default: false},
    },
    emits: ['again', 'asked', 'door', 'files', 'github', 'given', 'move', 'new_database', 'remote', 'restart', 'saved', 'version', 'walls'],
    data: function () {
        // typed: the card with something typed that waits for its button, 'form' or 'variables',
        // '' for none; is_versioned: whether a new version is asked
        return {typed: '', is_versioned: false};
    },
    computed: {
        takes_version: function () {
            return (this.view.type === 'files') || (this.view.version_folder !== null);
        },
        // The machine it is on; null when no machine's name says it
        machine: function () {
            const name = service_machine_of(this.view, this.state.remotes);
            return this.state.remotes.find(v => (v.name === name)) || null;
        },
        // The others a start may take, in their order
        others: function () {
            return this.view.remotes.filter(v => (v !== this.machine.name)).join(', ');
        },
        // The machine's CPU, memory and disk: 'memory 1.9 of 7.8 GB'
        machine_load: function () {
            return machine_facts(this.machine).map(v => ({label: v.label, text: `${(v.label === 'CPU') ? v.label : v.label.toLowerCase()} ${size_of(v)}`, tone: {full: 'bad', filling: 'warn'}[share_level(v.share)] || 'muted'}));
        },
        // Whether serviceman starts and stops it
        is_run: function () {
            return ['docker', 'shell'].includes(this.view.type);
        },
        // Whether it is given anything: what serviceman runs is, and anything else a store alone,
        // for whoever its wall signs in
        is_given: function () {
            const has_store = (this.entry.store !== undefined) && (this.entry.store !== null);
            return this.is_run || has_store || (this.view.auth !== null);
        },
    },
    watch: {
        // The form is made anew with what was read, and nothing is typed in it
        entry_key: function () {
            this.typed_set('form', false);
        },
    },
    methods: {
        apps_wall,
        typed_set: function (card, on) {
            if (on) {
                this.typed = card;
            }
            else if (this.typed === card) {
                this.typed = '';
            }
        },
        // Remove… asks where a new version is asked, in its place
        start_asked: function () {
            this.is_versioned = false;
            this.$emit('asked');
        },
        version_picked: function (event) {
            if (event.target.files.length > 0) {
                this.is_versioned = false;
            }
            this.$emit('version', event);
        },
        click_address: function () {
            page_under.open(['addresses', 'new'], 'New address');
        },
    },
};

// One of its machine's numbers in the fewest words: '11%', '1.9 of 7.8 GB'
function size_of(fact)
{
    const unit = fact.small.split(' ').pop();
    const has_unit = (fact.small !== '') && fact.value.endsWith(` ${unit}`);
    return [has_unit ? fact.value.slice(0, -unit.length - 1) : fact.value, fact.small].filter(v => (v !== '')).join(' ');
}

export default service_overview;
