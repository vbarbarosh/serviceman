import control_call from './control_call.js';
import folder_field from './folder_field.js';
import format_bytes from './format_bytes.js';
import machine_tile from './machine_tile.js';
import machine_tiles from './machine_tiles.js';
import page_under from './page_under.js';
import step_frame from './step_frame.js';
import under_page from './under_page.js';

const AT = ['move'];
const FOLDER_ICON = '<path d="M3 6.5A1.5 1.5 0 0 1 4.5 5H9l2 2h8.5A1.5 1.5 0 0 1 21 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5z"/>';
const ICONS = {
    folder: FOLDER_ICON,
    kept: '<ellipse cx="12" cy="6" rx="8" ry="3"/><path d="M4 6v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6"/><path d="M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"/>',
    mount: FOLDER_ICON,
    outside: FOLDER_ICON,
    volume: '<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/><path d="M4 7.5l8 4.5 8-4.5M12 12v9"/>',
    stays: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>',
    warns: '<path d="M12 3l9.5 17h-19z"/><path d="M12 10v4M12 17.5v.5"/>',
    stops: '<circle cx="12" cy="12" r="9"/><path d="M6 6l12 12"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    goes: '<path d="M4 12h15M13 6l6 6-6 6"/>',
    globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3z"/>',
    back: '<path d="M9 7l-5 5 5 5M4 12h11a5 5 0 0 1 0 10"/>',
};

// Move to another machine, a level under a service's page: which machine, its folder there where it
// names one, and what goes, looked at on both machines before anything is touched, each thing with
// where it goes and how much it is; what does not go, what is worth knowing and what stands in the
// way are said under them. Move begins it and leads back to the service's page, whose note says how
// far it is (service_move_notes).
//
//     view      the service as the status has it
//     state     the status
//     machine   the machine to begin with, '' for none picked
//
// Emits: begun, the move is under way; machine, there is no other machine yet: to add one
const service_move_page = {
    template: `
<under-page :at="AT" name="Move to another machine" :title="('Move ' + view.name + ' to another machine')" :lost="(none_said !== '')" :trouble="none_said" @open="open">
    <step-frame :says="(view.name + ' goes with its files, its settings and its address.')" :steps="steps" :step="0" mode="page" :switchable="false" :can_create="can_move" :busy="busy" busy_label="Beginning…" :create_label="((to === '') ? 'Move it' : ('Move it to ' + to))" summary_title="What it does" @cancel="click_cancel" @create="click_move">
        <template #machine>
            <div class="machine-cards mv-machines" role="radiogroup" aria-label="The machine it moves to">
                <machine-tile v-for="item of tiles" :key="item.value" :item="item" :on="(item.value === to)" :disabled="((item.why !== '') || busy)" :title="item.why" @click="machine_pick(item.value)"/>
                <button v-if="(tiles.length < 2)" type="button" class="machine-card mc-add" @click="$emit('machine')">
                    <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>
                    <b>Add a machine</b>
                    <span class="muted">its agent is one line to run there</span>
                </button>
            </div>
        </template>
        <template #folder>
            <div class="sf-field">
                <folder-field v-model="folder" :base="files_base" :where="to" none_says="the move makes it" use_row full class="sf-mono" :disabled="busy" :title="folder" :aria-label="('Its folder on ' + to)" @found="folder_look" @enter="folder_look"/>
            </div>
        </template>
        <template #goes>
            <p v-if="(to === '')" class="sf-hint">Pick a machine first: both are looked at, and nothing is touched.</p>
            <p v-else-if="(trouble !== '')" class="sf-hint bad" role="alert">{{ trouble }} <button type="button" class="link" @click="look">Look again</button></p>
            <p v-else-if="looking" class="sf-hint" role="status"><span class="spin"/>looking at what it has on {{ from }}, and at {{ to }}…</p>
            <div v-if="((plan !== null) && (rows.length > 0))" class="check-rows mv-rows" :class="{old: looking}">
                <div v-for="row of rows" :key="row.key" class="check-row" :class="('mv-' + row.kind)">
                    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" v-html="ICONS[row.kind]"/>
                    <span class="mv-what">
                        <span>{{ row.title }}</span>
                        <code v-if="(row.from !== '')">{{ row.from }}</code>
                        <span v-if="(row.to !== '')" class="mv-to"><span class="muted">on {{ to }}</span> <code>{{ row.to }}</code></span>
                        <span v-if="(row.note !== '')" class="muted">{{ row.note }}</span>
                        <label v-if="(row.use !== '')" class="mv-use"><input type="checkbox" :checked="use.includes(row.use)" :disabled="(busy || looking)" @change="use_change(row.use)">{{ row.use_label }}</label>
                    </span>
                    <span v-if="(row.size !== '')" class="mv-size">{{ row.size }}</span>
                </div>
            </div>
            <p v-else-if="((plan !== null) && (looking === false))" class="sf-hint">Nothing of it is on {{ from }} but itself: its settings are all that goes.</p>
        </template>
        <template #summary>
            <p v-for="line of lines" :key="line.icon" class="sum-line"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" v-html="ICONS[line.icon]"/><span>{{ line.text }}</span></p>
        </template>
        <template #note>
            <span v-if="(error !== '')" class="bad" role="alert">{{ error }}</span>
            <span v-else :class="((stops_count > 0) ? 'bad' : 'muted')" role="status">{{ note }}</span>
        </template>
    </step-frame>
</under-page>
`,
    components: {'folder-field': folder_field, 'machine-tile': machine_tile, 'step-frame': step_frame, 'under-page': under_page},
    props: {
        view: {type: Object, required: true},
        state: {type: Object, required: true},
        machine: {type: String, default: ''},
    },
    emits: ['begun', 'machine'],
    data: function () {
        // to: the machine picked; folder: its folder there as the field has it; use: the paths there
        // that are used as they are; plan: what serviceman says the move does, null until it did;
        // trouble: why it could not look; asked: how many times it was asked, the last one counts
        return {AT, ICONS, to: '', folder: '', use: [], plan: null, looking: false, trouble: '', asked: 0, busy: false, error: ''};
    },
    computed: {
        from: function () {
            return this.view.remotes[0];
        },
        // Why there is nothing to show here, '' while there is
        none_said: function () {
            const {name, type, remotes, move} = this.view;
            if ((type === 'files') || (type === 'external')) {
                return `${name} is on no machine of serviceman's: there is nothing to move.`;
            }
            if ((remotes.length !== 1) || remotes[0].startsWith('#')) {
                return `${name} runs on whichever of ${remotes.join(', ')} is there: that list is on its page, at Machine.`;
            }
            return (move.going === null) ? '' : `${name} is on its way to ${move.going.to}: its page says how far it is.`;
        },
        address: function () {
            return `/api/v1/services/${encodeURIComponent(this.view.name)}/move`;
        },
        files_base: function () {
            return (this.to === '') ? '' : `/api/v1/remotes/${encodeURIComponent(this.to)}/fs`;
        },
        // The machine it is on first, then the others
        tiles: function () {
            const tiles = machine_tiles(this.state, true).map(v => Object.assign(v, {why: v.away ? `${v.value} is offline` : ''}));
            const here = tiles.filter(v => (v.value === this.from)).map(v => Object.assign(v, {lines: ['it is here now'], meter: null, why: `${this.view.name} is there now`}));
            return here.concat(tiles.filter(v => (v.value !== this.from)));
        },
        steps: function () {
            const is_known = (this.plan !== null) && (this.looking === false) && (this.trouble === '');
            const out = [{key: 'machine', name: 'Machine', question: 'Where does it go?', says: '', answer: this.to}];
            if ((this.plan !== null) && (this.plan.folder !== null) && this.plan.folder.named) {
                out.push({key: 'folder', name: 'Folder', question: `Which folder on ${this.to}?`, says: '', answer: is_known ? this.plan.folder.to : ''});
            }
            out.push({key: 'goes', name: 'What goes', question: 'What goes with it?', says: '', answer: (is_known && (this.stops_count === 0)) ? 'looked at' : ''});
            return out;
        },
        stops_count: function () {
            return ((this.plan === null) || this.looking || (this.trouble !== '')) ? 0 : this.plan.stops.length;
        },
        can_move: function () {
            return (this.plan !== null) && (this.looking === false) && (this.trouble === '') && (this.stops_count === 0);
        },
        note: function () {
            if (this.to === '') {
                return 'Pick a machine first';
            }
            if (this.looking || (this.plan === null)) {
                return '';
            }
            if (this.stops_count > 0) {
                return (this.stops_count === 1) ? 'One thing stands in the way' : `${this.stops_count} things stand in the way`;
            }
            return '';
        },
        // What goes, then what stands in the way, what does not go and what to know before
        rows: function () {
            const {things, stops, stays, warns} = this.plan;
            const said = [['stops', stops], ['stays', stays], ['warns', warns]].flatMap(v => v[1].map(vv => ({kind: v[0], text: vv})));
            return things.map(v => thing_row(v, this.plan)).concat(said.map(v => row_make({key: `${v.kind} ${v.text}`, kind: v.kind, title: capital(v.text)})));
        },
        // How much goes, once that is known: none, where all of it is on that machine already
        goes_said: function () {
            if (this.plan === null) {
                return `Its files go to ${(this.to === '') ? 'the machine you pick' : this.to}, and its settings with it`;
            }
            return (this.plan.bytes > 0) ? `${format_bytes(this.plan.bytes)} goes to ${this.to}, and its settings with it` : `Its settings go to ${this.to}, and no files`;
        },
        lines: function () {
            const {name, publish, phase} = this.view;
            const there = (this.to === '') ? 'there' : `on ${this.to}`;
            const is_up = ['running', 'starting'].includes(phase);
            const out = [
                {icon: 'clock', text: is_up ? `${name} stops while its files go, and a visitor waits` : `Nothing starts ${name} while its files go`},
                {icon: 'goes', text: this.goes_said},
            ];
            if (publish.hosts.length > 0) {
                const more = (publish.hosts.length > 1) ? ` and ${publish.hosts.length - 1} more` : '';
                out.push({icon: 'globe', text: `Its address stays: ${publish.hosts[0]}${more}`});
            }
            out.push({icon: 'back', text: `If it does not start ${there}, it goes back and is on ${this.from} as before`});
            out.push({icon: 'kept', text: `What it has on ${this.from} stays there until you delete it`});
            return out;
        },
    },
    methods: {
        // Afresh each time it is opened: what was looked at before may have changed since
        open: function () {
            const free = this.tiles.filter(v => (v.why === ''));
            const first = free.find(v => (v.value === this.machine)) || ((free.length === 1) ? free[0] : undefined);
            Object.assign(this, {to: '', folder: '', use: [], plan: null, trouble: '', error: '', busy: false});
            if (first !== undefined) {
                this.machine_pick(first.value);
            }
        },
        machine_pick: function (name) {
            if ((name === this.to) && (this.trouble === '')) {
                return;
            }
            Object.assign(this, {to: name, folder: '', use: [], plan: null});
            this.look();
        },
        // What the field says once it is left, or a folder of its list is taken
        folder_look: function () {
            if ((this.plan !== null) && (this.folder !== '') && (this.folder !== this.plan.folder.to)) {
                this.use = [];
                this.look();
            }
        },
        use_change: function (full) {
            this.use = this.use.includes(full) ? this.use.filter(v => (v !== full)) : this.use.concat([full]);
            this.look();
        },
        look: async function () {
            const query = new URLSearchParams([['to', this.to]].concat((this.folder === '') ? [] : [['folder', this.folder]], this.use.map(v => ['use', v])));
            const asked = this.asked + 1;
            Object.assign(this, {asked, looking: true, trouble: '', error: ''});
            try {
                const plan = await control_call(`${this.address}?${query}`, 'GET');
                if (asked === this.asked) {
                    this.plan = plan;
                    this.folder = (plan.folder === null) ? '' : plan.folder.to;
                }
            }
            catch (error) {
                if (asked === this.asked) {
                    this.trouble = `${this.to} could not be looked at: ${error.message}.`;
                }
            }
            finally {
                if (asked === this.asked) {
                    this.looking = false;
                }
            }
        },
        click_cancel: function () {
            page_under.leave();
        },
        // Looked at once more by serviceman as it begins: what stands in the way by then is said here
        click_move: async function () {
            if (this.busy || (this.can_move === false)) {
                return;
            }
            this.busy = true;
            this.error = '';
            try {
                await control_call(this.address, 'POST', {to: this.to, folder: this.folder, use: this.use});
                if (page_under.is_open(AT)) {
                    page_under.leave();
                }
                this.$emit('begun');
            }
            catch (error) {
                this.error = `Not moved: ${error.message}`;
            }
            finally {
                this.busy = false;
            }
        },
    },
};

// One thing that goes, or that is there already: what it is, its paths and its size
function thing_row(thing, plan)
{
    const {kind, path, to, there, bring} = thing;
    const same = (to === path) || (kind === 'volume');
    const in_field = (kind === 'folder') && plan.folder.named;
    const inside = (kind === 'mount') ? `${path.slice(plan.folder.from.length + 1)}/` : '';
    const title = {
        folder: 'Its folder, with all that is in it',
        kept: 'What it keeps',
        mount: `${inside} in its folder, which its containers write`,
        volume: `Its docker volume ${thing.volume}`,
        outside: (thing.file === true) ? 'A file it was given' : 'A folder it was given',
    }[kind];
    const notes = [];
    if (bring && (there === 'left')) {
        notes.push(`What it left there when it moved away gives way to this.`);
    }
    if (bring && (there === null) && same && (kind !== 'volume')) {
        notes.push(`The same path on ${plan.to}.`);
    }
    if (bring === false) {
        notes.push(`The one on ${plan.to} is used as it is, and nothing is copied into it.`);
    }
    const can_use = (there === 'other') && ((kind === 'folder') || (kind === 'outside'));
    return row_make({
        key: `${kind} ${path || thing.volume}`,
        kind,
        title,
        from: ((kind === 'mount') || (kind === 'volume')) ? '' : path,
        to: (same || in_field || (kind === 'mount')) ? '' : to,
        size: bring ? ((thing.bytes === null) ? '' : format_bytes(thing.bytes)) : 'stays',
        note: notes.join(' '),
        use: can_use ? to : '',
        use_label: `Use ${(kind === 'folder') ? 'the folder' : 'the one'} that is there, as it is`,
    });
}

function row_make(row)
{
    return Object.assign({from: '', to: '', size: '', note: '', use: '', use_label: ''}, row);
}

function capital(text)
{
    return text.slice(0, 1).toUpperCase() + text.slice(1);
}

export default service_move_page;
