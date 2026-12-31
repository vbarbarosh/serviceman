import format_ms_ago from './format_ms_ago.js';
import secret_hidden from './secret_hidden.js';
import to_clipboard from './to_clipboard.js';

// A new version of an app folder from a script, a card of one line of its Settings: the curl line that
// sends a zip to this service, copied with a press, and under it once it was, with the tokens kept
// to this service; one is made here and copied once. What New version, a zip… in the head's ⋯ does in
// three steps, as one call for a deploy script.
const service_script = {
    template: `
<section class="card svc-set-card">
    <div class="svc-set-head">
        <b title="One call puts a zip in place: its data/ is left out, the app restarts, and a version that does not start gives way to the one before"><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="1.5"/><path d="M7 9l3 3-3 3M13 15h4"/></svg>New version from a script</b>
        <span class="svc-set-acts"><button type="button" @click="click_copy">{{ (copied === 'line') ? 'Copied' : 'Copy the command' }}</button></span>
    </div>
    <div v-if="open" class="svc-set-grid">
        <label>Command</label>
        <code>{{ curl_line }}</code>
        <label title="It sends a new version of this service, and does nothing else. The Tokens page rotates or revokes one">{{ (tokens.length > 1) ? 'Tokens' : 'Token' }}</label>
        <div>
            <p v-for="item of tokens" :key="item.label">{{ item.label }} <span class="muted">{{ used_text(item) }}</span></p>
            <button v-if="(made === null)" type="button" :disabled="busy" @click="make">Make a token for {{ view.name }}</button>
            <p v-if="(note !== '')" class="bad">{{ note }}</p>
        </div>
        <template v-if="(made !== null)">
            <label>The new one</label>
            <div class="line">
                <code class="tk-hidden">{{ secret_hidden(made.token, made.token) }}</code>
                <button type="button" @click="copy('token', made.token)">{{ (copied === 'token') ? 'Copied' : 'Copy' }}</button>
            </div>
            <label>With it in</label>
            <div class="line">
                <code class="tk-hidden">{{ secret_hidden(made_line, made.token) }}</code>
                <button type="button" @click="copy('made', made_line)">{{ (copied === 'made') ? 'Copied' : 'Copy' }}</button>
            </div>
            <p class="svc-warn">Copy it now: only its hash is kept.</p>
        </template>
    </div>
</section>
`,
    props: ['view'],
    data: function () {
        // tokens: the ones kept to this service alone; made: the one just made, to be copied this once;
        // open: the line was copied, and stands under it; note: why no token was made
        return {tokens: [], made: null, copied: '', busy: false, open: false, note: ''};
    },
    computed: {
        // The call as this page reaches serviceman, $TOKEN until one is made here
        curl_line: function () {
            return line_of(this.view.name, '$TOKEN');
        },
        made_line: function () {
            return line_of(this.view.name, this.made.token);
        },
    },
    methods: {
        secret_hidden,
        used_text,
        load: async function () {
            try {
                const answer = await fetch('/api/v1/tokens', {cache: 'no-store'});
                const body = await answer.json();
                this.tokens = body.tokens.filter(v => v.services.includes(this.view.name));
            }
            catch {
                // The list is a help beside the line, which is right without it
            }
        },
        // A token with the versions right on this service's machines, kept to this service
        make: async function () {
            this.busy = true;
            this.note = '';
            try {
                const body = {label: `${this.view.name}: new versions`, remotes: remotes_of(this.view), rights: ['versions'], services: [this.view.name]};
                const answer = await fetch('/api/v1/tokens', {method: 'POST', body: JSON.stringify(body)});
                const loaded = await answer.json();
                if (answer.ok === false) {
                    this.note = loaded.error;
                    return;
                }
                this.made = {label: loaded.item.label, token: loaded.token};
                this.copied = '';
                await this.load();
            }
            catch (error) {
                this.note = error.message;
            }
            finally {
                this.busy = false;
            }
        },
        // The line that was copied comes into view with its tokens; where nothing can be copied, on a page
        // that came by http, it is there to be selected
        click_copy: async function () {
            this.open = true;
            await this.copy('line', this.curl_line);
            await this.$nextTick();
            this.$el.scrollIntoView({block: 'nearest'});
        },
        copy: async function (what, text) {
            if (await to_clipboard(text)) {
                this.copied = what;
            }
        },
    },
    created: function () {
        this.load();
    },
};

// The machines a token for this service sees: the ones it names; every machine when it names
// none, or a tag, since a token names no tag
function remotes_of(view)
{
    const named = view.remotes.filter(v => (v.startsWith('#') === false));
    return ((named.length === 0) || (named.length < view.remotes.length)) ? ['*'] : named;
}

function line_of(name, token)
{
    return `curl -T ${name}.zip -H "Authorization: Bearer ${token}" ${window.location.origin}/api/v1/services/${encodeURIComponent(name)}/zip`;
}

function used_text(item)
{
    return (item.used_at === null) ? 'not used yet' : `used ${format_ms_ago(Date.now() - Date.parse(item.used_at))}`;
}

export default service_script;
