import head_spark from './head_spark.js';

// The numbers in the head of one thing, after its name and its buttons: a label over a value, out of
// how much in small beside it, and at its right a small chart of the last of it where it has one
// (head_spark). A dim one is the last number known, its chart grey with no dot on its end.
//
//     facts    [{label: 'Memory', value: '2.8 GB', small: 'of 8 GB' or none, title: '…', dim: false,
//               spark: head_spark's, empty while it is read, or null for none}, …]
const item_facts = {
    template: `
<dl class="item-facts">
    <div v-for="fact of facts" :key="fact.label" :class="{dim: fact.dim}" :title="fact.title">
        <dt>{{ fact.label }}</dt>
        <dd>{{ fact.value }}<small v-if="fact.small">{{ fact.small }}</small></dd>
        <span v-if="fact.spark" class="spark" aria-hidden="true">
            <svg :viewBox="('0 0 ' + SPARK_W + ' ' + SPARK_H)" preserveAspectRatio="none"><path class="spark-area" :d="fact.spark.area"/><path class="spark-line" :d="fact.spark.line"/></svg>
            <i v-if="((fact.dim === false) && (fact.spark.last !== null))" class="spark-dot" :style="{left: (fact.spark.last.x/SPARK_W*100 + '%'), top: (fact.spark.last.y/SPARK_H*100 + '%')}"/>
        </span>
    </div>
</dl>
`,
    props: {
        facts: {type: Array, required: true},
    },
    data: function () {
        return {SPARK_W: head_spark.W, SPARK_H: head_spark.H};
    },
};

export default item_facts;
