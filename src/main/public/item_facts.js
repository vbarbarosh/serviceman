import head_spark from './head_spark.js';
import share_level from './share_level.js';

// The facts in a page's head, between its name and its buttons: a label over a value, a note
// beside the value, and under it a small chart of its range where it has one (head_spark),
// else a bar, amber from 0.8 and red from 0.92 as a filling disk's. A dim fact is the last
// number known: its chart grey with no dot, and no bar. A note too long to stand beside the value
// has a line of its own under it (under: true). A phone shows the value alone, but for a note
// that is the whole the value is out of (whole: true). A fact of something else than the
// page's own thing says whose it is (of): Memory of server, on the page of a program that runs
// there. Every fact is as wide as the next, and its value has the room of a long one: what stands
// beside a number does not move as the number changes.
//
//     facts    [{label: 'Memory', of: 'server', value: '2.8 GB', small: 'of 8 GB', whole: true,
//               under: false, share: 0.35, title: '…', dim: false, mono: false,
//               spark: null or head_spark's, empty while read, icon: the inside of a 24x24 stroked
//               svg before the label, or none}, …]
const item_facts = {
    template: `
<dl class="item-facts">
    <div v-for="fact of facts" :key="fact.label" :class="{'fact-of': fact.of}" :title="fact.title">
        <dt><svg v-if="fact.icon" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true" v-html="fact.icon"/>{{ fact.label }}<template v-if="fact.of"> of {{ fact.of }}</template></dt>
        <dd :class="{dim: (fact.dim === true)}"><span class="fact-value">{{ fact.value }}</span><small v-if="(fact.small !== '')" :class="{mono: (fact.mono === true), under: (fact.under === true), whole: (fact.whole === true)}">{{ fact.small }}</small></dd>
        <span v-if="((fact.spark !== null) && (fact.spark !== undefined))" class="spark" :class="{dim: (fact.dim === true)}">
            <svg :viewBox="('0 0 ' + SPARK_W + ' ' + SPARK_H)" preserveAspectRatio="none" aria-hidden="true"><path class="spark-area" :d="fact.spark.area"/><path class="spark-line" :d="fact.spark.line"/></svg>
            <i v-if="((fact.dim !== true) && (fact.spark.last !== null))" class="spark-dot" :style="{left: (fact.spark.last.x/SPARK_W*100 + '%'), top: (fact.spark.last.y/SPARK_H*100 + '%')}"/>
        </span>
        <span v-else-if="((fact.share !== null) && (fact.dim !== true))" class="meter" :class="level(fact.share)"><i :style="{width: (Math.max(2, Math.round(fact.share*100)) + '%')}"/></span>
    </div>
</dl>
`,
    props: ['facts'],
    data: function () {
        return {SPARK_W: head_spark.W, SPARK_H: head_spark.H};
    },
    methods: {
        level: share_level,
    },
};

export default item_facts;
