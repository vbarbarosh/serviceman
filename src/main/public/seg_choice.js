// A few choices beside each other, one of them picked: pressed where it stands, with no list to open
//
//     v-model    the value picked
//     options    [{value, label, title, disabled}], the last two where there is a word to say
//     label      what is asked, for a screen reader
const seg_choice = {
    template: `
<span class="seg" role="radiogroup" :aria-label="label">
    <button v-for="item of options" :key="String(item.value)" type="button" role="radio" :class="{on: (item.value === modelValue)}" :aria-checked="String(item.value === modelValue)" :title="item.title" :disabled="(item.disabled === true)" @click="$emit('update:modelValue', item.value)">{{ item.label }}</button>
</span>
`,
    props: {
        modelValue: {type: [String, Boolean], required: true},
        options: {type: Array, required: true},
        label: {type: String, required: true},
    },
    emits: ['update:modelValue'],
};

export default seg_choice;
