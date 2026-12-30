import CATEGORIES from './categories.js';
import machine_bars_of from './machine_bars_of.js';
import machine_drawing from './machine_drawing.js';
import machine_is_new from './machine_is_new.js';
import machine_light from './machine_light.js';
import name_hue from './name_hue.js';
import page_head from './page_head.js';
import remote_state_text from './remote_state_text.js';
import remote_trouble_said from './remote_trouble_said.js';
import remote_unanswered_said from './remote_unanswered_said.js';
import service_address from './service_address.js';
import service_kind from './service_kind.js';
import service_machine_of from './service_machine_of.js';
import service_state_word from './service_state_word.js';
import service_trouble_said from './service_trouble_said.js';

// How many cells a card holds, ten rows of services and six of machines at four to a row: of a
// larger fleet the rest is said in the card's foot, a click from its own page
const SERVICES_MAX = 40;
const REMOTES_MAX = 24;

// A machine's three levels in the order its cell has them, the one its card's head says once
const LEVELS = [{key: 'cpu', label: 'CPU'}, {key: 'memory', label: 'Memory'}, {key: 'disk', label: 'Disk'}];
// How many high ones a cell says in words beside its levels: a third has no room on the line
const HIGH_MAX = 2;

// Home, the first page: everything there is, by name, each a click away. On the left every page
// in one list, with its count or the word of how it stands; on the right every service and every
// machine, a cell each, a machine with how much of its CPU, memory and disk is taken as three
// thin levels: a wall of numbers tires the eye, so only a high one is said in words. A name
// opens its page here, an address opens the app. What does not work is red, the reason in place
// of its address: trouble is said once, where the thing itself is.
// It comes first in its card as Home opens; what breaks while Home is open turns red where it
// stands, for a machine is often away for a few seconds and nothing may move under the pointer.
const home_pane = {
    template: `
<article id="detail" class="list home" aria-label="Home">
    <page-head category="home"/>
    <nav class="card home-pages" aria-label="Every page">
        <div v-for="group of groups" :key="group.name" class="home-group" role="group" :aria-label="group.name">
            <button v-for="item of group.items" :key="item.key" type="button" class="home-page" :class="{on: (item.key === from)}" :title="item.says" @click="$emit('pick', item.key)">
                <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true" v-html="item.icon"/>
                <span class="home-page-name">{{ item.name }}</span>
                <span v-if="(item.tally.text !== '')" class="home-page-tally" :class="item.tally.state" :title="item.tally.title">{{ item.tally.text }}</span>
            </button>
        </div>
    </nav>
    <div class="home-things">
        <section v-for="card of cards" :key="card.key" class="card" :aria-label="card.name">
            <div class="card-head">
                <h2><svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true" v-html="card.icon"/><button type="button" class="link home-head" :title="card.says" @click="$emit('pick', card.key)">{{ card.name }}</button><span v-if="(card.total > 0)" class="muted">{{ card.total }}</span></h2>
                <span v-if="card.cells.some(v => (v.levels.length > 0))" class="home-legend" title="How much of each is taken: orange from 80%, red from 92%"><span class="home-levels" aria-hidden="true"><span class="meter"><i style="height: 45%"/></span><span class="meter"><i style="height: 70%"/></span><span class="meter"><i style="height: 30%"/></span></span>CPU, memory, disk</span>
                <button v-if="(card.total > 0)" type="button" class="link dt-head-act" @click="$emit(card.make)"><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>{{ card.make_text }}</button>
            </div>
            <div v-if="(card.total === 0)" class="home-none">
                <p><b>{{ card.none }}</b><br>{{ card.none_says }}</p>
                <button type="button" class="primary add" @click="$emit(card.make)"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>{{ card.make_text }}</button>
            </div>
            <ul v-else class="home-cells">
                <li v-for="item of card.cells" :key="item.name" class="home-cell" :class="item.tone" @click.exact="$emit(card.open, item.name)">
                    <svg v-if="(card.key === 'remotes')" class="home-machine" viewBox="0 0 100 100" width="38" height="38" aria-hidden="true"><machine-drawing :kind="item.kind" :light="item.light" :work="item.work"/></svg>
                    <span v-else class="home-tile" :style="{'--hue': item.hue}" aria-hidden="true">{{ item.letter }}<i class="dot" :class="item.dot"/></span>
                    <span class="home-cell-text">
                        <a class="home-cell-name" :href="item.path" :title="item.title" @click.exact.prevent>{{ item.text }}</a>
                        <a v-if="(item.url !== '')" class="home-cell-address" :href="item.url" :title="item.line" target="_blank" rel="noopener" @click.stop>{{ item.line }}</a>
                        <span v-else class="home-cell-said"><span v-if="(item.line !== '')" class="home-cell-line" :title="item.line">{{ item.line }}</span><span v-for="level of item.high" :key="level.key" class="home-high" :class="level.level">{{ level.label }} {{ level.percent }}%</span></span>
                    </span>
                    <span v-if="(item.levels.length > 0)" class="home-levels" role="img" :aria-label="item.levels_said" :title="item.levels_said"><span v-for="level of item.levels" :key="level.key" class="meter" :class="level.level"><i v-if="(level.percent !== null)" :style="{height: (level.percent + '%')}"/></span></span>
                </li>
            </ul>
            <div v-if="(card.total > card.cells.length)" class="dt-foot"><button type="button" class="link" @click="$emit('pick', card.key)">and {{ card.total - card.cells.length }} more, on {{ card.name }} →</button></div>
        </section>
    </div>
</article>
`,
    components: {'machine-drawing': machine_drawing, 'page-head': page_head},
    emits: ['create', 'pick', 'remote', 'remote_new', 'select'],
    props: {
        // The page's state: its services and its machines
        state: {type: Object, required: true},
        // What each page says on its right, {key: {text, state, title}}; state bad or warn colours it
        tallies: {type: Object, required: true},
        // The page Home was opened from, marked in the list: the way back to it is in plain sight
        from: {type: String, default: ''},
    },
    data: function () {
        return {
            // The names in each card in the order they had as Home opened
            services_order: [],
            remotes_order: [],
        };
    },
    computed: {
        // Every page in its group, in the order of CATEGORIES
        groups: function () {
            const names = Array.from(new Set(CATEGORIES.map(v => v.group)));
            return names.map(v => ({name: v, items: CATEGORIES.filter(vv => vv.group === v).map(vv => Object.assign({tally: this.tally_of(vv.key)}, vv))}));
        },
        cards: function () {
            const services = {
                open: 'select',
                make: 'create',
                make_text: 'New service',
                none: 'No services yet',
                none_says: 'A service is something serviceman runs and answers for: a docker image, a program, a folder of files.',
            };
            const remotes = {
                open: 'remote',
                make: 'remote_new',
                make_text: 'New remote',
                none: 'No machines yet',
                none_says: 'A machine joins when its agent dials in: one line to run on it.',
            };
            return [
                Object.assign(services, card_of('services', this.service_cells, this.services_order, SERVICES_MAX)),
                Object.assign(remotes, card_of('remotes', this.machine_cells, this.remotes_order, REMOTES_MAX)),
            ];
        },
        service_cells: function () {
            return this.state.services.map(v => this.service_cell(v));
        },
        machine_cells: function () {
            return this.state.remotes.map(v => this.machine_cell(v));
        },
    },
    methods: {
        // A page's count or word; none of a kind says nothing
        tally_of: function (key) {
            const found = this.tallies[key];
            return ((found === undefined) || (found.text === '0')) ? {text: '', state: 'muted', title: ''} : found;
        },
        service_cell: function (service) {
            const text = service.title || service.name;
            const trouble = service_trouble_said(service, this.state.remotes, this.state.now);
            const doing = (service.doing === null) ? '' : (service.progress_text || service.doing);
            const said = trouble || doing;
            const address = service_address(service, this.state);
            const machine = service_machine_of(service, this.state.remotes) || service.remotes.join(', ');
            const where = (machine === '') ? '' : ` on ${machine}`;
            return {
                name: service.name,
                text,
                title: `${text}\n${service_state_word(service, this.state.remotes)} · ${service_kind(service).word}${where}`,
                path: `/services/${encodeURIComponent(service.name)}`,
                letter: Array.from(text)[0].toUpperCase(),
                hue: name_hue(service.name),
                dot: (trouble === '') ? service.phase : 'failed',
                tone: (trouble !== '') ? 'bad' : ((doing !== '') ? 'warn' : ''),
                line: said || address.host || 'no address',
                url: (said === '') ? address.url : '',
                high: [],
                levels: [],
                levels_said: '',
            };
        },
        machine_cell: function (remote) {
            const machine = ((remote.machine === null) || (remote.machine === undefined)) ? null : remote.machine;
            const trouble = remote_trouble_said(remote, this.state.health, this.state.now);
            const waiting = remote_unanswered_said(remote);
            const system = (machine === null) ? '' : (machine.os || machine.platform || '');
            const title = ((remote.title === null) || (remote.title === remote.name)) ? '' : remote.title;
            const named = machine_is_new(remote) ? remote_state_text(remote) : title;
            const levels = this.levels_of(remote);
            // The highest first; what is wrong with the machine has the line to itself
            const high = ((trouble !== '') || (waiting !== '')) ? [] : levels.filter(v => v.level !== '').sort((a, b) => (b.percent - a.percent)).slice(0, HIGH_MAX);
            return {
                name: remote.name,
                text: remote.name,
                title: `${remote.name}\n${[remote_state_text(remote), system].filter(v => v !== '').join(' · ')}`,
                path: `/remotes/${encodeURIComponent(remote.name)}`,
                kind: remote.kind,
                light: machine_light(remote, this.state.health, this.state.now),
                work: remote.work,
                tone: (trouble !== '') ? 'bad' : ((waiting !== '') ? 'warn' : ''),
                line: trouble || waiting || ((high.length > 1) ? '' : (named || system)),
                url: '',
                high,
                levels,
                levels_said: levels.map(v => v.said).join('\n'),
            };
        },
        // The three of a machine that is online, one it says no number for as an empty one; none
        // while it is away, for its line says since when instead
        levels_of: function (remote) {
            if (remote.phase !== 'online') {
                return [];
            }
            const bars = machine_bars_of(remote);
            return LEVELS.map(function ({key, label}) {
                const bar = bars.find(v => v.key === key);
                if (bar === undefined) {
                    return {key, label, percent: null, level: '', said: `${label}: the machine says no number`};
                }
                return {key, label, percent: bar.percent, level: bar.level, said: (key === 'cpu') ? `${label}: ${bar.text}` : `${label}: ${bar.percent}%, ${bar.text}`};
            });
        },
    },
    created: function () {
        this.services_order = order_of(this.service_cells);
        this.remotes_order = order_of(this.machine_cells);
    },
};

// The names of the cells, what does not work first, then by name
function order_of(cells)
{
    return cells.slice().sort((a, b) => (Number(b.tone === 'bad') - Number(a.tone === 'bad')) || by_name(a, b)).map(v => v.name);
}

// A card of the page of this key: its cells in this order, the ones that came since after them,
// at most this many
function card_of(key, cells, order, max)
{
    const page = CATEGORIES.find(v => v.key === key);
    const places = new Map(order.map((v, i) => [v, i]));
    const sorted = cells.slice().sort((a, b) => (place_of(places, a) - place_of(places, b)) || by_name(a, b));
    return {key, name: page.name, icon: page.icon, says: page.says, total: cells.length, cells: sorted.slice(0, max)};
}

function place_of(places, cell)
{
    return places.has(cell.name) ? places.get(cell.name) : places.size;
}

function by_name(a, b)
{
    return a.text.localeCompare(b.text, undefined, {numeric: true});
}

export default home_pane;
