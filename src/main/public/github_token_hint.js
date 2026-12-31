import github_token_address from './github_token_address.js';

// What is said under the field for a token: when one is needed, and how it is made on GitHub, by
// a link to its form there once the repository is known.
//
//     given   what the repository's address names (github_address_parse), or null
//     brief   its field says when one is needed: here the way to one alone, as GitHub's buttons are called
const github_token_hint = {
    template: `
<p v-if="(brief === false)">Only for a private repository. <template v-if="(given !== null)"><a :href="address" target="_blank" rel="noopener">Make one on GitHub ↗</a>: its form opens filled in. Pick <b>Only select repositories</b> and <b>{{ given.repo }}</b>, press <b>Generate token</b>, and paste it here.</template></p>
<p v-else-if="(given !== null)"><a :href="address" target="_blank" rel="noopener">Make one on GitHub ↗</a> <b>Only select repositories</b> → <b>{{ given.repo }}</b> → <b>Generate token</b></p>
`,
    props: {
        given: {type: Object, default: null},
        brief: {type: Boolean, default: false},
    },
    computed: {
        address: function () {
            return github_token_address(this.given, Date.now());
        },
    },
};

export default github_token_hint;
