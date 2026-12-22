import app_host_of from './app_host_of.js';

// The Name step of a form that makes an app: its name, and under it the address it opens at, or
// what is wrong with the name once something is typed.
//
// v-model: the name
//
//     wrong          why it cannot be called that, '' when it can (app_name_wrong)
//     suffix         what its address has after its name: localhost
//     placeholder    a name such an app could have
//
// Emits: enter, to go on from it
const app_name_field = {
    template: `
<div class="sf-field">
    <label for="app-new-name">Name</label>
    <input id="app-new-name" ref="name" :value="modelValue" class="sf-mono" :class="{wrong: is_wrong}" :placeholder="placeholder" maxlength="63" spellcheck="false" autocomplete="off" autocapitalize="none" aria-describedby="app-new-name-hint" :aria-invalid="is_wrong" @input="$emit('update:modelValue', $event.target.value.trim())" @keydown.enter="$emit('enter')">
    <p id="app-new-name-hint" class="sf-hint" :class="{bad: is_wrong}">
        <template v-if="is_wrong">{{ wrong }}</template>
        <template v-else>small letters, digits, <code>-</code> and <code>_</code><template v-if="(modelValue !== '')">; it opens at <code>{{ app_host_of(modelValue, suffix) }}</code></template></template>
    </p>
</div>
`,
    props: {
        modelValue: {type: String, required: true},
        wrong: {type: String, required: true},
        suffix: {type: String, required: true},
        placeholder: {type: String, required: true},
    },
    emits: ['enter', 'update:modelValue'],
    computed: {
        // Said once something is typed: an empty name is said beside Next, not in red
        is_wrong: function () {
            return (this.modelValue !== '') && (this.wrong !== '');
        },
    },
    methods: {
        app_host_of,
        focus: function () {
            this.$refs.name.focus({preventScroll: true});
        },
    },
};

export default app_name_field;
