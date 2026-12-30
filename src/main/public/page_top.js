import crumbs_bar from './crumbs_bar.js';
import machine_drawing from './machine_drawing.js';

// The top of every page, one and the same whatever the page is: the crumbs in a thin row of their
// own, under them the head of what is open, its picture, its name and a line of what it is, and
// under it the tabs of a thing that has some. Each stands where it stands on every other page, and
// is as tall. The picture and the name are drawn here at once, before the page is read; the page
// fills in the rest (head_fill): beside the name how it stands and its buttons, never at the far
// end of a wide window, and its line, its numbers and its tabs.
const page_top = {
    template: `
<div class="page-bar">
    <crumbs-bar :category="category" :trail="trail" @go="$emit('go', $event)" @pick="$emit('pick', $event)"/>
    <div class="page-head" :class="{'no-line': lost}">
        <svg v-if="(tile.machine !== null)" class="page-machine" viewBox="0 0 100 100" width="38" height="38" aria-hidden="true"><machine-drawing :kind="tile.machine.kind" :light="tile.machine.light" :work="tile.machine.work"/></svg>
        <span v-else class="page-tile" :style="{'--hue': tile.hue}" aria-hidden="true"><svg v-if="(tile.letter === '')" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" v-html="tile.icon"/><template v-else>{{ tile.letter }}</template></span>
        <div class="page-head-text">
            <div class="page-head-line">
                <h1 class="page-name" :title="title">{{ title }}</h1>
                <div id="head-state"></div>
                <div id="head-acts" class="bar-acts"></div>
            </div>
            <div id="head-says"></div>
        </div>
        <div id="head-facts"></div>
    </div>
    <div id="head-tabs"></div>
</div>
`,
    components: {'crumbs-bar': crumbs_bar, 'machine-drawing': machine_drawing},
    emits: ['go', 'pick'],
    props: {
        // The category open, a key of categories.js, or 'home' for Home; '' for a page with none
        category: {type: String, required: true},
        // The crumbs after the first two, as page_crumbs makes them
        trail: {type: Array, required: true},
        // What is open, as its crumb calls it
        title: {type: String, required: true},
        // Its picture: {icon, letter, hue, machine}: icon is the inside of a 24x24 stroked svg on a
        // tile of the hue, letter an app's in its place, or ''; machine what one is drawn as in
        // place of the tile, {kind, light, work}, or null
        tile: {type: Object, required: true},
        // There is nothing to show there: no line comes, and the name stands in the middle
        lost: {type: Boolean, default: false},
    },
};

export default page_top;
