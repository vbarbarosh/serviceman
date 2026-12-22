import overview_icons from './overview_icons.js';

// One subject in a card: its title, an aside, and its facts in the default slot, each a div of a
// dt and a dd (.facts). What a tab of the page shows has no card here: the tab is the place for it.
const overview_card = {
    template: `
<section class="card">
    <div class="card-head ov-card-head">
        <h2><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true" v-html="icons[icon]"/>{{ title }}</h2>
        <span v-if="$slots.aside" class="muted ov-card-aside"><slot name="aside"/></span>
    </div>
    <dl class="card-body facts"><slot/></dl>
</section>
`,
    props: ['icon', 'title'],
    computed: {
        icons: function () {
            return overview_icons;
        },
    },
};

export default overview_card;
