import control_call from './control_call.js';
import github_address_parse from './github_address_parse.js';
import github_commit_said from './github_commit_said.js';
import github_token_hint from './github_token_hint.js';
import plural from './plural.js';
import refusal_said from './refusal_said.js';

// A service's repository on GitHub, a card of its Settings beside the form's own (service_form):
// which one it is, and in a few words how what runs here stands with it, Look again asking anew;
// what to do about it is the note's under the head (service_github_note_said). Edit opens the
// fields that connect it, put another one or another token in the place of what it has, or let it
// go. GitHub is asked with what was typed before any of it is kept, and no version comes in by it.
//
//     view       the service, as the status has it
//     news       how it stands with its repository (service_github_news), null until it is known
//     looking    GitHub is asked again because a person pressed
//     editing    the card that is open, 'github' when it is this one; '' for none
//     before     the address it had until it was let go here, offered to connect again; or ''
//
// Emits: edit(card, is_typed), 'github' to be opened, '' to be closed, and whether something is
// typed in it; look, GitHub to be asked again; saved(before), another repository is kept, or none,
// before being the one let go, or ''
const service_github_card = {
    template: `
<div id="svc-github" class="card svc-sec svc-github" :class="{open: is_open, dim: ((editing !== '') && (is_open === false))}">
    <div class="svc-head">
        <b><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 19c-5 1.5-5-2.5-7-3m14 6v-3.87a3.37 3.37 0 0 0-.94-2.61c3.14-.35 6.44-1.54 6.44-7A5.44 5.44 0 0 0 20 4.77 5.07 5.07 0 0 0 19.91 1S18.73.65 16 2.48a13.38 13.38 0 0 0-7 0C6.27.65 5.09 1 5.09 1A5.07 5.07 0 0 0 5 4.77a5.44 5.44 0 0 0-1.5 3.78c0 5.42 3.3 6.61 6.44 7A3.37 3.37 0 0 0 9 18.13V22"/></svg>GitHub</b>
        <span v-if="(is_open === false)" class="svc-sum">
            <span v-if="is_connected"><a :href="view.github" target="_blank" rel="noopener">{{ view.github.replace('https://github.com/', '') }} ↗</a></span>
            <span v-else>no repository</span>
            <span v-if="(says !== '')">{{ says }}</span>
        </span>
        <span class="list-right">
            <button v-if="((is_open === false) && can_look)" type="button" title="Ask GitHub now whether there is a newer one" @click="$emit('look')">Look again</button>
            <button v-if="(is_open === false)" type="button" :disabled="(editing !== '')" @click="$emit('edit', 'github')">{{ is_connected ? 'Edit' : 'Connect' }}</button>
        </span>
    </div>
    <form v-if="is_open" @submit.prevent="submit" @keydown.esc="$emit('edit', '')">
        <div class="grid svc-body">
            <label for="svc-github-address">Repository</label>
            <div>
                <input id="svc-github-address" ref="address" v-model.trim="address" :class="{wrong: is_wrong}" inputmode="url" placeholder="https://github.com/you/notes" spellcheck="false" autocomplete="off" autocapitalize="none" :aria-invalid="is_wrong" aria-describedby="svc-github-address-hint">
                <p id="svc-github-address-hint" :class="(is_wrong ? 'bad' : 'muted')">{{ is_wrong ? 'An address on GitHub, like https://github.com/you/notes' : 'As the browser shows it; the address of a folder in it takes that folder alone.' }}</p>
            </div>
            <label for="svc-github-token">Token</label>
            <div>
                <input id="svc-github-token" ref="token" v-model.trim="token" class="secret" :placeholder="token_says" spellcheck="false" autocomplete="off" autocapitalize="none" aria-describedby="svc-github-token-hint">
                <github-token-hint id="svc-github-token-hint" class="muted" :given="given"/>
            </div>
        </div>
        <div class="svc-foot">
            <div class="svc-foot-says">
                <p v-if="(trouble !== '')" class="bad" role="alert">{{ trouble }}</p>
                <p v-else class="muted">{{ foot }}</p>
            </div>
            <div class="svc-foot-acts">
                <button v-if="is_connected" type="button" class="link" :disabled="(busy !== '')" title="It goes on as it is, and no new version is taken from there; the token stays in Secrets" @click="click_disconnect">Disconnect</button>
                <button type="button" :disabled="(busy !== '')" @click="$emit('edit', '')">Cancel</button>
                <button type="submit" class="primary" :disabled="((busy !== '') || (can_save === false))"><span v-if="(busy === 'save')" class="spin"/>{{ (busy === 'save') ? 'asking GitHub…' : (is_connected ? 'Save' : 'Connect') }}</button>
            </div>
        </div>
    </form>
</div>
`,
    components: {'github-token-hint': github_token_hint},
    props: {
        view: {type: Object, required: true},
        news: {type: Object, default: null},
        looking: {type: Boolean, default: false},
        editing: {type: String, default: ''},
        before: {type: String, default: ''},
    },
    emits: ['edit', 'look', 'saved'],
    data: function () {
        // busy: what is on its way, 'save' or 'disconnect', or ''; trouble: why the last one was
        // not taken, or ''
        return {address: '', token: '', busy: '', trouble: ''};
    },
    computed: {
        is_open: function () {
            return (this.editing === 'github');
        },
        is_connected: function () {
            return (typeof this.view.github === 'string');
        },
        // What the address names (github_address_parse), or null
        given: function () {
            return github_address_parse(this.address);
        },
        is_wrong: function () {
            return (this.address !== '') && (this.given === null);
        },
        // What its fields open with
        address_now: function () {
            return this.is_connected ? this.view.github : this.before;
        },
        is_typed: function () {
            return (this.address !== this.address_now) || (this.token !== '');
        },
        can_save: function () {
            return (this.given !== null) && ((this.is_connected === false) || this.is_typed);
        },
        has_token_refused: function () {
            const {news} = this;
            return (news !== null) && (news.trouble !== null) && news.trouble.token;
        },
        // Left empty, the one kept stays; one that GitHub does not take is asked for anew
        token_says: function () {
            const {news} = this;
            const is_taken = (news !== null) && news.has_token && (this.has_token_refused === false);
            return (is_taken && (this.address === this.view.github)) ? 'kept in Secrets' : 'github_pat_…';
        },
        // The button that takes a new version, by its name on the page
        press: function () {
            return (this.view.type === 'files') ? 'Update from GitHub' : 'Update';
        },
        // What it says beside its buttons; a tooltip on Disconnect is not seen on a phone
        foot: function () {
            const source_says = `Its new versions come from there, each once you press ${this.press}.`;
            const has_token = this.is_connected && (this.news !== null) && this.news.has_token;
            return has_token ? `${source_says} Disconnect leaves the token in Secrets.` : source_says;
        },
        can_look: function () {
            return this.is_connected && (this.looking === false) && (this.news !== null);
        },
        says: function () {
            if (this.is_connected === false) {
                return `its new versions can come from one, each once you press ${this.press}`;
            }
            return (this.looking || (this.news === null)) ? 'asking GitHub…' : stands_said(this.news, Date.now());
        },
    },
    watch: {
        is_open: {
            immediate: true,
            handler: function (now) {
                this.token = '';
                this.trouble = '';
                this.address = this.address_now;
                if (now) {
                    this.$nextTick(() => this.$refs[this.has_token_refused ? 'token' : 'address'].focus({preventScroll: true}));
                }
            },
        },
        is_typed: function (now) {
            if (this.is_open) {
                this.$emit('edit', 'github', now);
            }
        },
    },
    methods: {
        submit: async function () {
            if ((this.busy !== '') || (this.can_save === false)) {
                return;
            }
            const is_same = (this.given.address === this.view.github);
            const is_done = await this.ask('save', 'PUT', {address: this.given.address, token: this.token});
            if (is_done) {
                this.$emit('edit', '');
                this.$emit('saved', '');
                if (is_same) {
                    this.$emit('look');
                }
            }
        },
        click_disconnect: async function () {
            const {github} = this.view;
            const is_done = await this.ask('disconnect', 'DELETE');
            if (is_done) {
                this.$emit('edit', '');
                this.$emit('saved', github);
            }
        },
        // Whether serviceman took it; why not is said in the card's foot
        ask: async function (busy, method, body) {
            this.busy = busy;
            this.trouble = '';
            try {
                await control_call(`/api/v1/services/${encodeURIComponent(this.view.name)}/github`, method, body);
                return true;
            }
            catch (error) {
                this.trouble = refusal_said(error.message);
                return false;
            }
            finally {
                this.busy = '';
            }
        },
    },
};

// How what runs here stands with the last commit there (service_github_news)
function stands_said({trouble, state, last, newer}, now)
{
    if (trouble !== null) {
        return trouble.said;
    }
    if (state === 'same') {
        const {title, made} = github_commit_said(last, now);
        return `its last commit runs here: ${title}, ${made}`;
    }
    if (['newer', 'apart'].includes(state)) {
        return (newer === null) ? 'newer commits there' : plural(newer, '1 newer commit there', '# newer commits there');
    }
    return {absent: 'what runs here is not there', older: 'what runs here is ahead of it', unknown: 'which commit runs here is not known'}[state];
}

export default service_github_card;
