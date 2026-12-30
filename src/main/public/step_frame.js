import head_fill from './head_fill.js';

// The frame every create form stands in, a card of its own. Its name is the page's, in the head on
// top (page_top), where the form fills in its line and the switch Step by step | One page. Step by
// step, the steps are in a band on top of it (a number, the name, the answer under each one done, a
// line joining them; a click on a done one goes back to it; on a phone, the step's name, Step n of
// m and a bar), one question a screen with one line under it, and a bar at its foot: Back or Cancel
// on the left, Show serviceman.json and Next or Create on the right, and beside a Next that waits,
// why. One page, the same steps as sections, each under its question, and beside them what Create
// makes, with Cancel and Create side by side under it and the form's note under them: that side
// stays in view however long the sections are, so neither button is ever looked for. Both are drawn
// from the one model of the form that holds the frame, so the switch keeps every answer. The form
// gives each step its body as a slot named after the step's key, the summary as the slot summary, a
// line for the foot, or for under Create, as the slot note, and the link to what Create writes as
// the slot json.
//
// Emits: step, mode, cancel, create; typed, an answer typed or picked anew: what the note said of
// the ones before is old
const step_frame = {
    template: `
<div class="step-frame" :class="('sf-as-' + mode)" @input="typed" @change="typed" @click="click_tile">
    <head-fill v-if="(says !== '')" :at="under_at" :says="says">
        <template #acts>
            <span v-if="switchable" class="seg sf-mode" role="group" aria-label="How the form is shown" title="Every answer is kept when you switch">
                <button type="button" :class="{on: (mode === 'steps')}" :aria-pressed="(mode === 'steps')" @click="$emit('mode', 'steps')">Step by step</button>
                <button type="button" :class="{on: (mode === 'page')}" :aria-pressed="(mode === 'page')" @click="$emit('mode', 'page')">One page</button>
            </span>
        </template>
    </head-fill>
    <template v-if="(mode === 'steps')">
        <div class="sf-band">
            <ol class="sf-steps">
                <li v-for="(item, index) of steps" :key="item.key" :class="{done: (index < step_index), now: (index === step_index), later: (index > step_index)}">
                    <button type="button" :disabled="(index > step_index)" :aria-current="((index === step_index) ? 'step' : null)" @click="$emit('step', index)">
                        <span class="sf-num" aria-hidden="true">
                            <svg v-if="(index < step_index)" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="3"><path d="M5 12l5 5 9-10"/></svg>
                            <template v-else>{{ index + 1 }}</template>
                        </span>
                        <span class="sf-name">{{ item.name }}<small v-if="((index < step_index) && (item.answer !== ''))" :title="item.answer">{{ item.answer }}</small></span>
                    </button>
                </li>
            </ol>
            <div class="sf-phone-steps" aria-hidden="true">
                <span><b>{{ step_now.name }}</b><span class="muted">Step {{ step_index + 1 }} of {{ steps.length }}</span></span>
                <span class="sf-bar"><i :style="{width: (((step_index + 1)*100/steps.length) + '%')}"/></span>
            </div>
        </div>
        <div ref="body" class="sf-body" tabindex="-1">
            <h2>{{ step_now.question }}</h2>
            <p v-if="has_says(step_now)" class="sf-says">{{ step_now.says }}</p>
            <slot :name="step_now.key"/>
        </div>
    </template>
    <div v-else class="sf-page">
        <div class="sf-sections">
            <div v-for="(item, index) of steps" :key="item.key" class="sf-section">
                <h3>
                    <span class="sf-num" :class="{done: (item.answer !== '')}" aria-hidden="true">
                        <svg v-if="(item.answer !== '')" viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="3"><path d="M5 12l5 5 9-10"/></svg>
                        <template v-else>{{ index + 1 }}</template>
                    </span>
                    {{ item.question }}
                </h3>
                <div class="sf-section-body"><slot :name="item.key"/></div>
            </div>
        </div>
        <aside class="sf-summary">
            <div class="sf-side">
                <h3>{{ summary_said }}</h3>
                <div class="sf-sum-list"><slot name="summary"/></div>
                <div class="sf-acts">
                    <button type="button" :disabled="busy" @click="$emit('cancel')">Cancel</button>
                    <button type="button" class="primary" :disabled="(busy || (can_create === false))" @click="$emit('create')">{{ busy ? busy_label : create_label }}</button>
                </div>
                <span class="sf-note"><slot name="note"/></span>
                <span class="sf-json"><slot name="json"/></span>
            </div>
        </aside>
    </div>
    <div v-if="(mode === 'steps')" class="sf-foot">
        <button v-if="(step_index > 0)" type="button" :disabled="busy" @click="$emit('step', step_index - 1)"><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg>Back</button>
        <button v-else type="button" :disabled="busy" @click="$emit('cancel')">Cancel</button>
        <span class="sf-note"><slot name="note"/></span>
        <span class="sf-json"><slot name="json"/></span>
        <template v-if="(step_index < (steps.length - 1))">
            <span v-if="((can_next === false) && (next_title !== ''))" class="muted sf-waits">{{ next_title }}</span>
            <button type="button" class="primary" :disabled="(can_next === false)" :title="next_title" @click="$emit('step', step_index + 1)">Next<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg></button>
        </template>
        <button v-else type="button" class="primary" :disabled="(busy || (can_create === false))" @click="$emit('create')">{{ busy ? busy_label : create_label }}</button>
    </div>
</div>
`,
    components: {'head-fill': head_fill},
    // Where the page it stands on is under a list (under_page); a page of its own is under none
    inject: {under_at: {default: () => []}},
    emits: ['cancel', 'create', 'mode', 'step', 'typed'],
    computed: {
        // The step open, never past the last: a form whose steps shrink keeps standing
        step_index: function () {
            return Math.min(this.step, this.steps.length - 1);
        },
        step_now: function () {
            return this.steps[this.step_index];
        },
        // An edit on one page saves what is there; a new one is made, whatever its button calls it
        summary_said: function () {
            if (this.summary_title !== '') {
                return this.summary_title;
            }
            if (this.create_label.startsWith('Save')) {
                return 'What Save writes';
            }
            return this.create_label.startsWith('Create') ? 'What Create makes' : 'What it makes';
        },
    },
    watch: {
        // The keys go on to the step opened
        step_index: async function () {
            await this.$nextTick();
            this.keys_take();
        },
    },
    methods: {
        has_says: function (item) {
            return (typeof item.says === 'string') && (item.says !== '');
        },
        // To its first box, or to the tile picked of the first there are; with nothing to answer,
        // to the step itself, for Tab and Page Down
        keys_take: function () {
            const body = this.$refs.body;
            // Drawn on one page by now, or gone
            if ((body === undefined) || (body === null)) {
                return;
            }
            const first = body.querySelector('input:enabled:not([type=file]), select:enabled, textarea:enabled, [role=radio]:enabled');
            const picked = ((first !== null) && first.matches('[role=radio]')) ? body.querySelector('[role=radio][aria-checked=true]:enabled') : null;
            (picked || first || body).focus({preventScroll: true});
        },
        // While Create is under way its note says how it goes, whatever is typed
        typed: function () {
            if (this.busy === false) {
                this.$emit('typed');
            }
        },
        // A tile picked is an answer, as a box typed in is
        click_tile: function (event) {
            if (event.target.closest('[role=radio]') !== null) {
                this.typed();
            }
        },
    },
    props: {
        // The line under the page's name: what the form makes; '' for a form on its thing's own page,
        // whose head is that thing's, and for one whose page says it (under_page)
        says: {type: String, default: ''},
        // [{key, name, question, says, answer}]: says is the one line under the question; answer
        // is what was picked, shown under a step done
        steps: {type: Array, required: true},
        // The step open, step by step
        step: {type: Number, required: true},
        // 'steps' or 'page'
        mode: {type: String, required: true},
        // Whether the open step has what it needs to go on, and why not when it has not
        can_next: {type: Boolean, default: true},
        next_title: {type: String, default: ''},
        create_label: {type: String, default: 'Create'},
        // false while there is nothing to create or to save yet: what is edited is being read
        can_create: {type: Boolean, default: true},
        // What the primary says while Create is under way
        busy_label: {type: String, default: 'Creating…'},
        // What the summary beside one page is headed with, for a form that neither makes nor saves
        summary_title: {type: String, default: ''},
        // false for a form that is shown one way only: an edit on one page
        switchable: {type: Boolean, default: true},
        busy: {type: Boolean, default: false},
    },
};

export default step_frame;
