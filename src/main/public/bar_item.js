import head_fill from './head_fill.js';
import item_facts from './item_facts.js';
import state_pill from './state_pill.js';
import tab_ink from './tab_ink.js';

// What the page of one thing fills in of the head on top (page_top): how it stands and what can be
// done to it now, the slot, right after its name; under them a line of what it is; its numbers after
// that; and its tabs, a row of their own under the head. Nothing of the page under it is taken by a
// head. A phone's row of tabs is moved by a finger, and has those of More ▾ in it too.
//
//     name     what it is, to tell one thing's tabs from another's
//     state    how it stands: {tone, text, title}, as a pill says it (state_pill); title: the whole
//              of what the text says short, or none; null for one with nothing to say of it
//     says     a line of what it is, cut where the room ends; #says: the same with links in it
//     facts    its numbers (item_facts)
//     tabs     [{key, label, icon, count}, …], icon the inside of a 24x24 stroked svg; count: how
//              many are in it, or none; no tabs for a page that is one
//     more     the tabs under More ▾, as many
//     tab      the key of the tab open
//     @tab     a tab picked: its key
//     #state   what more is said beside the pill
const bar_item = {
    template: `
<head-fill :says="says">
    <template #says><slot name="says">{{ says }}</slot></template>
    <template #state>
        <state-pill v-if="(state !== null)" :tone="state.tone" :text="state.text" :title="(state.title || state.text)"/>
        <slot name="state"/>
    </template>
    <template #acts><slot/></template>
    <template #facts><item-facts v-if="(facts.length > 0)" :facts="facts"/></template>
    <template #tabs>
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
    </template>
</head-fill>
`,
    components: {'head-fill': head_fill, ink: tab_ink, 'item-facts': item_facts, 'state-pill': state_pill},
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
