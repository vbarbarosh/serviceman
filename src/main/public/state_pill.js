// A row's state as the kit draws it: a pill, soft, edged, with its dot: run green, idle grey
// (asleep, an empty ring), bad red, busy orange, acc the accent. A text longer than the room it
// has is cut with an ellipsis, inside the pill.
const state_pill = {
    template: `<span class="st-pill" :class="tone"><i aria-hidden="true"/><span>{{ text }}</span></span>`,
    props: {
        tone: {type: String, required: true},
        text: {type: String, required: true},
    },
};

export default state_pill;
