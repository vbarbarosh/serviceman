import state_pill from './state_pill.js';
import tab_ink from './tab_ink.js';

// What the page of one thing puts in the bar on top, beside its name there: how it stands, its
// tabs, and what can be done to it now, the slot. One row for all of it, and nothing of the page
// under it is taken by a head. While something is open under the page the bar is its crumbs alone.
//
//     name     what it is, to tell one thing's tabs from another's
//     state    how it stands: {tone, text}, as a pill says it (state_pill)
//     tabs     [{key, label, icon}, …], icon the inside of a 24x24 stroked svg
//     tab      the key of the tab open
//     @tab     a tab picked: its key
const bar_item = {
    template: `
<Teleport defer to="#bar-item">
    <state-pill :tone="state.tone" :text="state.text" :title="state.text"/>
    <nav class="tabs bar-tabs">
        <button v-for="item of tabs" :key="item.key" type="button" class="tab" :class="{on: (tab === item.key)}" :aria-current="((tab === item.key) ? 'page' : null)" @click="$emit('tab', item.key)"><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true" v-html="item.icon"/>{{ item.label }}</button>
        <ink :mark="(name + ':' + tab)"/>
    </nav>
    <div class="bar-acts"><slot/></div>
</Teleport>
`,
    components: {ink: tab_ink, 'state-pill': state_pill},
    props: {
        name: {type: String, required: true},
        state: {type: Object, required: true},
        tabs: {type: Array, required: true},
        tab: {type: String, required: true},
    },
    emits: ['tab'],
};

export default bar_item;
