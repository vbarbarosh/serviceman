// A row's state as the kit draws it: a pill, soft, edged, with its dot: run green, idle grey
// (asleep, an empty ring), bad red, busy orange, acc the accent. A text longer than the room it
// has is cut with an ellipsis, inside the pill. What follows the state's word, " · up 2d", is a
// part of its own: a head in one row leaves it out (item-brief).
const state_pill = {
    template: `<span class="st-pill" :class="tone" :title="text"><i aria-hidden="true"/><span>{{ word }}<span v-if="(rest !== '')" class="st-pill-rest">{{ rest }}</span></span></span>`,
    props: {
        tone: {type: String, required: true},
        text: {type: String, required: true},
    },
    computed: {
        word: function () {
            return this.text.split(' · ')[0];
        },
        rest: function () {
            return this.text.slice(this.word.length);
        },
    },
};

export default state_pill;
