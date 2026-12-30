import CATEGORIES, {HOME} from './categories.js';

// Where you are, on top of every page: `Home › Remotes › vps1 › Docker › web`. The first two
// crumbs are buttons, Home and the category, each opening its page at once, the category's list
// from the list itself too; no menu. Every other crumb but the last goes back up to it. On Home its
// button is the only crumb, its icon in the accent. On a phone the name in the header leads there,
// and the category is its icon alone over a thing of its list, so the trail keeps one line. A page
// has its head in the same row, after its name, which is the page's title there: a category's
// (page_head), and the page of one thing (bar_item).
const crumbs_bar = {
    template: `
<div class="page-bar">
<div class="crumbs-bar" role="navigation" aria-label="Where you are">
    <button type="button" class="crumb-pick crumb-home" :class="{here: (category === 'home')}" :title="home.says" :aria-label="home.name" @click="$emit('pick', 'home')">
        <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true" v-html="home.icon"/>
        <span class="crumb-name">{{ home.name }}</span>
    </button>
    <!-- A step keeps its › with it: a narrow screen wraps a whole step, never the › alone -->
    <span v-if="(category !== 'home')" class="crumb-step">
        <span class="crumb-sep" aria-hidden="true">›</span>
        <component :is="((trail.length === 0) ? 'h1' : 'span')" class="crumb-list">
            <button type="button" class="crumb-pick" :title="now.says" :aria-label="now.name" @click="$emit('pick', category)">
                <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true" v-html="now.icon"/>
                <span class="crumb-name">{{ now.name }}</span>
            </button>
        </component>
    </span>
    <span v-for="(crumb, index) of trail" :key="index" class="crumb-step">
        <span class="crumb-sep" aria-hidden="true">›</span>
        <button v-if="(crumb.to !== null)" type="button" class="crumb-link" @click="$emit('go', crumb.to)">{{ crumb.label }}</button>
        <h1 v-else-if="crumb.head" class="crumb-here" :title="crumb.label">{{ crumb.label }}</h1>
        <b v-else class="crumb-here" aria-current="page">{{ crumb.label }}</b>
    </span>
</div>
<div id="bar-item"></div>
</div>
`,
    emits: ['go', 'pick'],
    props: {
        // The category open, a key of categories.js, or 'home' for Home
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
