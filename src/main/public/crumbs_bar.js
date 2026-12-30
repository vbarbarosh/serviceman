import CATEGORIES, {HOME} from './categories.js';

// Where you are, on top of every page, a thin row of its own: `Home › Remotes › vps1 › Docker ›
// web`, in the same place, of the same size and weight on each of them. The first two crumbs are
// buttons, Home and the category, each opening its page at once, the category's list from the list
// itself too; no menu. Every other crumb but the last goes back up to it. A trail longer than the row
// cuts its long names alone.
const crumbs_bar = {
    template: `
<div class="crumbs-bar" role="navigation" aria-label="Where you are">
    <button v-if="(category !== '')" type="button" class="crumb-link" :title="home.says" :aria-current="((category === 'home') ? 'page' : null)" @click="$emit('pick', 'home')">{{ home.name }}</button>
    <span v-if="((category !== '') && (category !== 'home'))" class="crumb-step">
        <span class="crumb-sep" aria-hidden="true">›</span>
        <button type="button" class="crumb-link" :title="now.says" :aria-current="((trail.length === 0) ? 'page' : null)" @click="$emit('pick', category)">{{ now.name }}</button>
    </span>
    <span v-for="(crumb, index) of trail" :key="index" class="crumb-step">
        <span v-if="((category !== '') || (index > 0))" class="crumb-sep" aria-hidden="true">›</span>
        <button v-if="(crumb.to !== null)" type="button" class="crumb-link" :title="crumb.label" @click="$emit('go', crumb.to)">{{ crumb.label }}</button>
        <span v-else class="crumb-here" aria-current="page" :title="crumb.label">{{ crumb.label }}</span>
    </span>
</div>
`,
    emits: ['go', 'pick'],
    props: {
        // The category open, a key of categories.js, or 'home' for Home; '' for a page with none
        category: {type: String, required: true},
        // The crumbs after the first two, as page_crumbs makes them
        trail: {type: Array, required: true},
    },
    data: function () {
        return {home: HOME};
    },
    computed: {
        now: function () {
            return CATEGORIES.find(v => v.key === this.category) || HOME;
        },
    },
};

export default crumbs_bar;
