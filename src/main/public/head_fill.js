import page_under from './page_under.js';

// What a page fills in of the head on top (page_top), while it is the one open: something open
// under its list has the head for itself.
//
//     at       the steps to it under the page's list (page_under), [] for the page itself
//     says     the line under its name: what it is; tone 'bad' or 'warn' where it says what is wrong
//     slots    state: how it stands, right after the name; acts: its buttons, after that; says: the
//              line, where it has links in it (says is its text all the same, for its title); facts:
//              its numbers; tabs: a row under the head
const head_fill = {
    template: `
<template v-if="is_open">
    <Teleport defer to="#head-state"><slot name="state"/></Teleport>
    <Teleport defer to="#head-acts"><slot name="acts"/></Teleport>
    <Teleport defer to="#head-says"><p class="page-head-says" :class="tone" :title="says"><slot name="says">{{ says }}</slot></p></Teleport>
    <Teleport defer to="#head-facts"><slot name="facts"/></Teleport>
    <Teleport defer to="#head-tabs"><slot name="tabs"/></Teleport>
</template>
`,
    props: {
        at: {type: Array, default: () => []},
        says: {type: String, default: ''},
        tone: {type: String, default: ''},
    },
    computed: {
        is_open: function () {
            return page_under.is_open(this.at);
        },
    },
};

export default head_fill;
