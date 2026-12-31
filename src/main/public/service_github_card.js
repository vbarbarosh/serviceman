import control_call from './control_call.js';
import github_address_parse from './github_address_parse.js';
import github_commit_said from './github_commit_said.js';
import github_token_hint from './github_token_hint.js';
import plural from './plural.js';
import refusal_said from './refusal_said.js';

const SITE = 'https://github.com/';

// A service's repository on GitHub, a card of its Settings (service_form): its address and its token
// in fields, and in a few words how what runs here stands with it, Look again asking anew; what to
// do about it is the note's under the head (service_github_note_said). With none it is one line,
// and Connect gives it the fields. What is typed is saved with the rest of the page, by the same
// Save: GitHub is asked before any of it is kept, and no version comes in by it. An address taken
// away lets the repository go.
//
//     view       the service, as the status has it
//     news       how it stands with its repository (service_github_news), null until it is known
//     looking    GitHub is asked again because a person pressed
//     asked      the page led here to connect it, or to give it another token
//     tried      the page's Save was pressed: what is wrong is said from then on
//     before     the address it had until it was let go here, offered to connect again; or ''
//
// Emits: change({changes, problem, save, cancel}), what is typed and not saved (service_form), or
// null; look, GitHub to be asked again; saved(before), another repository is kept, or none, before
// being the one let go, or ''
const service_github_card = {
    template: `
<section id="svc-github" class="card svc-set-card">
    <div class="svc-set-head">
        <b><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 19c-5 1.5-5-2.5-7-3m14 6v-3.87a3.37 3.37 0 0 0-.94-2.61c3.14-.35 6.44-1.54 6.44-7A5.44 5.44 0 0 0 20 4.77 5.07 5.07 0 0 0 19.91 1S18.73.65 16 2.48a13.38 13.38 0 0 0-7 0C6.27.65 5.09 1 5.09 1A5.07 5.07 0 0 0 5 4.77a5.44 5.44 0 0 0-1.5 3.78c0 5.42 3.3 6.61 6.44 7A3.37 3.37 0 0 0 9 18.13V22"/></svg>GitHub</b>
        <span class="svc-set-acts">
            <button v-if="can_look" type="button" title="Ask GitHub now whether there is a newer version" @click="$emit('look')">Look again</button>
            <button v-if="(is_open === false)" type="button" title="Its new versions come from a repository, each once you press for it" @click="open">Connect</button>
        </span>
    </div>
    <div v-if="is_open" class="svc-set-grid">
        <label for="svc-github-address" title="As the browser shows it; the address of a folder in it takes that folder alone">Repository</label>
        <div>
            <div class="line">
                <input id="svc-github-address" ref="address" v-model.trim="address" :class="{changed: (address !== address_now), wrong: (trouble !== '')}" inputmode="url" placeholder="https://github.com/you/notes" spellcheck="false" autocomplete="off" autocapitalize="none" :aria-invalid="String(trouble !== '')">
                <button type="button" class="x" title="Take this repository away: it goes on as it is, and no new version comes from there" aria-label="Take this repository away" @click="click_away">×</button>
            </div>
            <p v-if="(trouble !== '')" class="bad">{{ trouble }}</p>
        </div>
        <label for="svc-github-token">Token</label>
        <div>
            <input id="svc-github-token" ref="token" v-model.trim="token" class="secret" :class="{changed: (token !== '')}" :placeholder="token_says" spellcheck="false" autocomplete="off" autocapitalize="none">
            <github-token-hint v-if="((is_connected === false) || has_token_refused || (address !== address_now))" class="muted" brief :given="given"/>
        </div>
        <template v-if="(is_connected && (is_said_above === false))">
            <label>Version</label>
            <span>{{ says }}</span>
        </template>
    </div>
</section>
`,
    components: {'github-token-hint': github_token_hint},
    props: {
        view: {type: Object, required: true},
        news: {type: Object, default: null},
        looking: {type: Boolean, default: false},
        asked: {type: Boolean, default: false},
        tried: {type: Boolean, default: false},
        before: {type: String, default: ''},
    },
    emits: ['change', 'look', 'saved'],
    data: function () {
        // address, token: as typed; kept: the address just saved, until the status says it too, then
        // null; is_asked: Connect was pressed
        return {address: this.view.github || '', token: '', kept: null, is_asked: false};
    },
    computed: {
        // The repository it has, '' for none
        address_now: function () {
            return (this.kept === null) ? (this.view.github || '') : this.kept;
        },
        is_connected: function () {
            return (this.address_now !== '');
        },
        is_open: function () {
            return this.is_connected || this.is_asked;
        },
        // What the address names (github_address_parse), or null
        given: function () {
            return github_address_parse(this.address);
        },
        // Why what is typed cannot be saved, or ''
        problem: function () {
            if (this.address === '') {
                return (this.token === '') ? '' : 'Which repository is the token for?';
            }
            return (this.given === null) ? 'An address on GitHub, like https://github.com/you/notes' : '';
        },
        trouble: function () {
            return this.tried ? this.problem : '';
        },
        // What the page saves with the rest, or null for nothing
        change: function () {
            const changes = (this.address === this.address_now) ? [] : [`repository ${name_of(this.address_now)} → ${name_of(this.address)}`];
            if (this.token !== '') {
                changes.push('token for GitHub changed');
            }
            return (changes.length === 0) ? null : {changes, problem: this.problem, save: this.save, cancel: this.cancel};
        },
        has_token_refused: function () {
            const {news} = this;
            return (news !== null) && (news.trouble !== null) && news.trouble.token;
        },
        // Left empty, the one kept stays; one that GitHub does not take is asked for anew
        token_says: function () {
            if (this.address !== this.address_now) {
                return 'only for a private repository';
            }
            if (this.has_token_refused) {
                return 'github_pat_…';
            }
            return ((this.news !== null) && this.news.has_token) ? 'kept in Secrets' : 'only for a private repository';
        },
        // Why GitHub does not say how it stands: the note under the head says it, but for files, which
        // have none
        is_said_above: function () {
            return (this.view.type !== 'files') && (this.looking === false) && (this.news !== null) && (this.news.trouble !== null);
        },
        can_look: function () {
            return this.is_connected && (this.looking === false) && (this.news !== null);
        },
        says: function () {
            return (this.looking || (this.news === null)) ? 'asking GitHub…' : stands_said(this.news, Date.now());
        },
    },
    watch: {
        asked: {
            immediate: true,
            handler: function (now) {
                if (now) {
                    this.open();
                }
            },
        },
        change: function (now) {
            this.$emit('change', now);
        },
        // What was kept a moment ago, or a repository somebody changed elsewhere: shown, unless
        // another is being typed
        'view.github': function (now, was) {
            if (this.address === (this.kept || was || '')) {
                this.address = now || '';
            }
            this.kept = null;
        },
    },
    methods: {
        // Its fields, with the repository it had last, and the cursor where something is to be typed
        open: function () {
            this.is_asked = true;
            if ((this.is_connected === false) && (this.address === '')) {
                this.address = this.before;
            }
            this.$nextTick(() => this.$refs[this.has_token_refused ? 'token' : 'address'].focus({preventScroll: true}));
        },
        click_away: function () {
            this.address = '';
            this.token = '';
            this.is_asked = this.is_connected;
        },
        cancel: function () {
            this.address = this.address_now;
            this.token = '';
            this.is_asked = false;
        },
        // '' once serviceman took it, else why not, for the page to say; name is the service's, which may
        // have been saved under another one just now
        save: async function (name) {
            const {address, address_now, given, token} = this;
            const url = `/api/v1/services/${encodeURIComponent(name)}/github`;
            try {
                await ((given === null) ? control_call(url, 'DELETE') : control_call(url, 'PUT', {address: given.address, token}));
            }
            catch (error) {
                return refusal_said(error.message);
            }
            this.kept = (given === null) ? '' : given.address;

            // What was typed meanwhile stays typed, for the next Save
            if (this.address === address) {
                this.address = this.kept;
            }
            if (this.token === token) {
                this.token = '';
            }
            this.is_asked = false;
            this.$emit('saved', (given === null) ? address_now : '');

            // The same one with another token: nothing on the page changes that would have it asked
            if (this.kept === address_now) {
                this.$emit('look');
            }
            return '';
        },
    },
};

function name_of(address)
{
    return (address === '') ? 'none' : address.replace(SITE, '');
}

// How what runs here stands with the last commit there (service_github_news)
function stands_said({trouble, state, last, newer}, now)
{
    if (trouble !== null) {
        return trouble.said;
    }
    if (state === 'same') {
        const {title, made} = github_commit_said(last, now);
        return `the last commit there: ${title}, ${made}`;
    }
    if (['newer', 'apart'].includes(state)) {
        return (newer === null) ? 'newer commits there' : plural(newer, '1 newer commit there', '# newer commits there');
    }
    return {absent: 'what runs here is not there', older: 'what runs here is ahead of it', unknown: 'which commit runs here is not known'}[state];
}

export default service_github_card;
