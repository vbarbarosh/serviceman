import name_cell from './name_cell.js';
import state_pill from './state_pill.js';

// A state's pill, by its dot
const TONES = {running: 'run', failed: 'bad', starting: 'busy', stopping: 'busy'};

// One cell of a database's row, as database_rows.js makes it: its name over what it is or what is
// wrong, its state a pill. A click on an app's name opens it.
const database_cell = {
    template: `
<name-cell v-if="(column.key === 'name')" :icon="row.icon" :name="row.name" :line="(is_wrong ? row.detail : row.aside)" :tone="(is_wrong ? 'bad' : '')"/>
<template v-else-if="(column.key === 'engine')">{{ row.engine }}</template>
<template v-else-if="(column.key === 'machine')">{{ row.machine }}</template>
<span v-else-if="(column.key === 'size')" :class="{'muted dt-none': (row.size === '—')}">{{ row.size }}</span>
<span v-else-if="(column.key === 'apps')" class="db-apps">
    <span class="dt-ph-words muted">used by </span>
    <span v-if="(row.apps.length === 0)" class="muted">{{ row.no_apps }}</span>
    <template v-for="(name, index) of row.apps" v-else :key="name"><button type="button" class="link" @click.stop="$emit('select', name)">{{ name }}<span v-if="(index < (row.apps.length - 1))" class="db-comma">,</span></button></template>
</span>
<state-pill v-else-if="(column.key === 'state')" :tone="(TONES[row.dot] || 'idle')" :text="row.state"/>
`,
    components: {'name-cell': name_cell, 'state-pill': state_pill},
    props: {
        row: {type: Object, required: true},
        column: {type: Object, required: true},
    },
    emits: ['select'],
    data: function () {
        return {TONES};
    },
    computed: {
        // What is wrong is said where its state does not say it all: a machine away is its pill's word
        is_wrong: function () {
            return this.row.bad && (this.row.detail !== '');
        },
    },
};

export default database_cell;
