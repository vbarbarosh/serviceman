import control_call from './control_call.js';
import read_repeat from './read_repeat.js';
import service_github_note from './service_github_note.js';
import service_github_note_said from './service_github_note_said.js';
import service_version_waits from './service_version_waits.js';

// GitHub is asked again while the page is looked at, once a minute with a token. It answers 60
// questions an hour without one, all of serviceman's apps together: it is asked every fifth
// minute then.
const NEWS_EVERY_MS = 60*1000;
const NEWS_MINUTES_PUBLIC = 5;

// The repository on GitHub that a service's new versions come from, on its page: how the service
// stands with it, asked again while the page is looked at, and under the head a note while something
// there waits for a person, with the press that takes its last commit (service_github_note). Its
// card in Settings is told what is known, so that GitHub is asked once for the two of them.
//
//     view       the service, as the status has it
//     remotes    the machines, as the status has them
//     shown      whether the page is where any of it is said: GitHub is not asked elsewhere
//     busy       its files are being replaced: how that goes is said in the note's place
//
// Emits: told({news, is_looking}), what is known changed: how it stands (service_github_news), null
// until GitHub answered, and whether it is asked because a person pressed; token, one is wanted;
// changed, the service took a new version
//
// look(), called by the page, asks at once.
const service_github = {
    template: `<service-github-note v-if="(note !== null)" :note="note" :busy="(is_updating || is_looking)" :waits="service_version_waits(view, remotes)" @act="act"/>`,
    components: {'service-github-note': service_github_note},
    props: {
        view: {type: Object, required: true},
        remotes: {type: Array, required: true},
        shown: {type: Boolean, default: false},
        busy: {type: Boolean, default: false},
    },
    emits: ['changed', 'token', 'told'],
    data: function () {
        // news_at: when GitHub was last asked; news_nth: the number of the last question, as the
        // answer of one before it is nobody's
        // is_updating: Update was pressed and has no answer yet; pressed: how the last one went,
        // {done, at, error}, or null
        return {news: null, news_at: 0, news_nth: 0, is_looking: false, is_updating: false, pressed: null};
    },
    computed: {
        // Files that are served as they are have their button in the head
        note: function () {
            return ((this.view.type === 'files') || (this.shown === false) || this.busy) ? null : service_github_note_said(this.news, this.pressed, Date.now());
        },
        told: function () {
            return {news: this.news, is_looking: this.is_looking};
        },
    },
    watch: {
        told: {
            immediate: true,
            handler: function (told) {
                this.$emit('told', told);
            },
        },

        // Another repository
        'view.github': function () {
            this.news = null;
            this.pressed = null;
            this.news_anew();
        },

        // What was done with it may have been a new version, asked for here or on another page
        busy: function (now) {
            if ((now === false) && (this.is_updating === false)) {
                this.news_anew();
            }
        },
        shown: function () {
            this.news_again();
        },
    },
    mounted: function () {
        this.news_again();
        this.news_stop = read_repeat(NEWS_EVERY_MS, this.news_again);
    },
    unmounted: function () {
        this.news_stop();
    },
    methods: {
        service_version_waits,
        look: async function () {
            this.is_looking = true;
            if ((this.pressed !== null) && (this.pressed.done === null)) {
                this.pressed = null;
            }
            await this.news_read();
            this.is_looking = false;
        },
        // serviceman away, or the repository let go meanwhile, leaves what was known: the page says
        // the one, the status the other
        news_read: async function () {
            const nth = this.news_nth + 1;
            this.news_nth = nth;
            this.news_at = Date.now();
            try {
                const news = await control_call(`/api/v1/services/${encodeURIComponent(this.view.name)}/github`, 'GET');
                if (nth === this.news_nth) {
                    this.news = news;
                }
            }
            catch {
                return;
            }
        },

        // Once it is time to ask again. Nothing new comes in over a field that is being filled in.
        news_again: async function () {
            const minutes = Math.round((Date.now() - this.news_at)/NEWS_EVERY_MS);
            const least = ((this.news === null) || this.news.has_token) ? 1 : NEWS_MINUTES_PUBLIC;
            if (this.shown && (minutes >= least) && (this.busy === false) && (this.is_updating === false) && (is_typing() === false)) {
                await this.news_read();
            }
        },
        news_anew: function () {
            this.news_at = 0;
            this.news_again();
        },
        act: async function (action) {
            if (action === 'update') {
                await this.update();
            }
            else if (action === 'look') {
                await this.look();
            }
            else {
                this.$emit('token');
            }
        },

        // The last commit of its repository, in the place of what runs. It goes to its end though
        // the page is left: one that failed is told by the news then.
        update: async function () {
            this.is_updating = true;
            this.pressed = null;
            try {
                const done = await control_call(`/api/v1/apps/${encodeURIComponent(this.view.name)}/github`, 'PUT', {address: this.view.github});
                this.pressed = {done, at: Date.now(), error: ''};
            }
            catch (error) {
                this.pressed = {done: null, at: Date.now(), error: error.message};
            }
            this.$emit('changed');
            await this.news_read();
            this.is_updating = false;
        },
    },
};

function is_typing()
{
    return (document.activeElement !== null) && ['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement.tagName);
}

export default service_github;
