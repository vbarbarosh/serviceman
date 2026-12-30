import token_sections_said from './token_sections_said.js';
import token_words from './token_words.js';

// What a token may do, a line for each section it has rights in: the section's name and its sentence. The same
// on the token's own page, beside its form and in the form's last step.
const token_lines = {
    template: `<span class="tk-lines"><span v-for="row of rows" :key="row.value"><b>{{ row.label }}</b> <token-words :parts="row.said"/></span></span>`,
    components: {'token-words': token_words},
    props: {
        token: {type: Object, required: true},
    },
    computed: {
        rows: function () {
            return token_sections_said(this.token);
        },
    },
};

export default token_lines;
