import format_playtime from './format_playtime.js';
import {nextTick} from 'vue';

// The lines entered in a terminal, each with its moment of the recording, a way to it. Apart from
// what plays them (token_recording), which is drawn again with every frame: there may be thousands.
//
//     lines    {id, at, what, moment}, the oldest first: moment null for one whose part is gone
//     now      the one entered last by now, null for none yet
//
// Emits: pick(line)
const recording_lines = {
    template: `
<section class="tr-entered">
    <h3 class="tr-title">{{ title }}</h3>
    <ol ref="list" class="tr-lines">
        <li v-for="line of lines" :key="line.id">
            <button type="button" :class="{on: (line === now)}" :aria-current="(line === now)" :disabled="(line.moment === null)" :title="title_of(line)" @click="$emit('pick', line)">
                <span class="tr-at">{{ (line.moment === null) ? '–' : format_playtime(line.moment) }}</span>
                <code>{{ line.what }}</code>
            </button>
        </li>
    </ol>
</section>
`,
    props: {
        lines: {type: Array, required: true},
        now: {type: Object, default: null},
    },
    emits: ['pick'],
    computed: {
        title: function () {
            return (this.lines.length === 1) ? 'One line entered' : `${this.lines.length.toLocaleString('en-US')} lines entered`;
        },
    },
    watch: {
        now: function () {
            this.now_show();
        },
    },
    methods: {
        format_playtime,
        title_of: function (line) {
            return (line.moment === null) ? 'That part of the recording is gone' : `Play from here, ${new Date(line.at).toLocaleString('en-GB')}`;
        },
        // The line of now stays in sight in the list, and the page stays where it is
        now_show: async function () {
            await nextTick();
            const {list} = this.$refs;
            const button = list ? list.querySelector('button.on') : null;
            if (button === null) {
                return;
            }
            const {offsetHeight, offsetTop} = button.parentElement;
            const top = offsetTop - list.offsetTop;
            if ((top < list.scrollTop) || ((top + offsetHeight) > (list.scrollTop + list.clientHeight))) {
                list.scrollTop = top - (list.clientHeight - offsetHeight)/2;
            }
        },
    },
    mounted: function () {
        this.now_show();
    },
};

export default recording_lines;
