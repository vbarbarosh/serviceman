// A block of the Machine card: its title over its facts, as machine_facts_of has them, and under them what
// else belongs there, in the slot; `is_lines` has each fact on a line, its name at the left. A long one is
// folded: a row with its count, which a press opens. It is drawn again when its block is another, not with
// every beat of the machine.
const machine_block = {
    template: `
<section class="ov-block">
    <h3 v-if="(block.is_folded !== true)">{{ block.title }}</h3>
    <h3 v-else>
        <button type="button" class="ov-block-fold" :aria-expanded="is_open" @click="click_fold">
            <svg class="fold-mark" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>{{ block.title }}<span class="muted">{{ block.facts.length }}</span>
        </button>
    </h3>
    <dl v-if="is_open" class="facts" :class="{'ov-lines': block.is_lines}">
        <div v-for="(fact, i) in block.facts" :key="i">
            <dt>{{ fact.label }}</dt>
            <dd v-if="fact.is_code"><code>{{ fact.value }}</code></dd>
            <dd v-else><span :class="{bad: fact.is_bad}">{{ fact.value }}</span><span v-for="(text, j) in fact.more" :key="j" class="muted">{{ text }}</span></dd>
        </div>
        <slot/>
    </dl>
</section>
`,
    props: ['block'],
    data: function () {
        return {is_open: (this.block.is_folded !== true)};
    },
    methods: {
        click_fold: function () {
            this.is_open = (this.is_open === false);
        },
    },
};

export default machine_block;
