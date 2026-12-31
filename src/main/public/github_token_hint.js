import github_token_address from './github_token_address.js';

// What is said under the field for a token: when one is needed, and how it is made on GitHub, by
// a link to its form there once the repository is known.
//
//     given   what the repository's address names (github_address_parse), or null
const github_token_hint = {
    template: `<p>Only for a private repository. <template v-if="(given !== null)"><a :href="address" target="_blank" rel="noopener">Make one on GitHub ↗</a>: its form opens filled in. Pick <b>Only select repositories</b> and <b>{{ given.repo }}</b>, press <b>Generate token</b>, and paste it here.</template></p>`,
    props: {
        given: {type: Object, default: null},
    },
    computed: {
        address: function () {
            return github_token_address(this.given, Date.now());
        },
    },
};

export default github_token_hint;
