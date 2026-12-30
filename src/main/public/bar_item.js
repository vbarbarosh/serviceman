import state_pill from './state_pill.js';
import tab_ink from './tab_ink.js';

// What the page of one thing puts in the bar on top, beside its name there: how it stands, a line
// of what it is, its tabs, its numbers, and what can be done to it now, the slot. One row for all
// of it, and nothing of the page under it is taken by a head. While something is open under the
// page the bar is its crumbs alone. The numbers stand in the room the rest leaves, as many as fit
// it. A phone's row of tabs is moved by a finger, and has those of More ▾ in it too.
//
//     name     what it is, to tell one thing's tabs from another's
//     state    how it stands: {tone, text, title}, as a pill says it (state_pill); title: the whole
//              of what the text says short, or none; null for one with nothing to say of it
//     says     a line of what it is, cut where the room ends, or ''; a phone has none
//     facts    its numbers: [{label, value, dim, title}, …]; dim: the last known, of one away
//     tabs     [{key, label, icon, count}, …], icon the inside of a 24x24 stroked svg; count: how
//              many are in it, or none; no tabs for a page that is one
//     more     the tabs under More ▾, as many
//     tab      the key of the tab open
//     @tab     a tab picked: its key
//     #state   what more is said beside the pill
const bar_item = {
    template: `
<Teleport defer to="#bar-item">
    <state-pill v-if="(state !== null)" :tone="state.tone" :text="state.text" :title="(state.title || state.text)"/>
    <slot name="state"/>
    <p v-if="(says !== '')" class="page-head-says" :title="says">{{ says }}</p>
    <div v-if="(tabs.length > 0)" class="bar-row">
        <nav class="tabs bar-tabs">
            <button v-for="item of tabs.concat(more)" :key="item.key" type="button" class="tab" :class="{on: (tab === item.key), 'tab-more': more.includes(item)}" :aria-current="((tab === item.key) ? 'page' : null)" @click="click_tab(item.key)"><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true" v-html="item.icon"/>{{ item.label }}<span v-if="((item.count !== null) && (item.count !== undefined))" class="tab-count">{{ item.count }}</span></button>
            <span v-if="(more.length > 0)" class="item-menu-wrap">
                <button type="button" class="tab" :class="{on: (more_now !== null)}" :aria-expanded="more_open" @click="more_open = (more_open === false)"><svg v-if="(more_now !== null)" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true" v-html="more_now.icon"/>{{ (more_now === null) ? 'More' : more_now.label }}<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></button>
                <span v-if="more_open" class="item-menu" role="menu">
                    <button v-for="item of more" :key="item.key" type="button" role="menuitem" :class="{on: (tab === item.key)}" @click="click_tab(item.key)"><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true" v-html="item.icon"/>{{ item.label }}</button>
                </span>
            </span>
            <ink :mark="(name + ':' + tab)"/>
        </nav>
    </div>
    <p v-if="(facts.length > 0)" class="bar-facts"><span v-for="fact of facts" :key="fact.label" :class="{dim: fact.dim}" :title="fact.title">{{ fact.label }} <b>{{ fact.value }}</b></span></p>
    <div v-if="$slots.default" class="bar-acts"><slot/></div>
</Teleport>
`,
    components: {ink: tab_ink, 'state-pill': state_pill},
    props: {
        name: {type: String, required: true},
        state: {type: Object, default: null},
        says: {type: String, default: ''},
        facts: {type: Array, default: () => []},
        tabs: {type: Array, default: () => []},
        more: {type: Array, default: () => []},
        tab: {type: String, default: ''},
    },
    emits: ['tab'],
    data: function () {
        return {more_open: false};
    },
    computed: {
        // The tab open under More ▾, which names the button while it is; null for one of the row
        more_now: function () {
            return this.more.find(v => v.key === this.tab) || null;
        },
    },
    methods: {
        click_tab: function (key) {
            this.more_open = false;
            this.$emit('tab', key);
        },
        // A click outside More ▾, or Esc, puts it away
        menu_away: function (event) {
            const inside = (event.type === 'click') ? (event.target.closest('.bar-row .item-menu-wrap') !== null) : (event.key !== 'Escape');
            if (inside === false) {
                this.more_open = false;
            }
        },
    },
    mounted: function () {
        document.addEventListener('click', this.menu_away);
        document.addEventListener('keydown', this.menu_away);
    },
    unmounted: function () {
        document.removeEventListener('click', this.menu_away);
        document.removeEventListener('keydown', this.menu_away);
    },
};

export default bar_item;
