import agent_url_of from './agent_url_of.js';
import name_cell from './name_cell.js';
import settled from './settled.js';
import snippet from './snippet.js';
import state_pill from './state_pill.js';
import state_read from './state_read.js';
import step_frame from './step_frame.js';

const TOKEN_BYTES = 32;
const DEFAULT_PREFIX = 'auto-';
// As the config takes them (join_from_json)
const SHORTEST_TOKEN = 16;
const RE_WORD = /^[a-z0-9][a-z0-9_-]*$/;
const WORD_RULE = 'small letters, digits, - and _';
const JOIN_ICON = '<rect x="3" y="4" width="13" height="10" rx="1.5"/><path d="M7 19h5M9.5 14v5"/><path d="M19 15v6M16 18h6"/>';

// Machines that join by themselves: one secret that lets a machine nobody has written down join
// the fleet, and the tags it may claim when it does, all of it the config's `join` block. While
// none may, it is let step by step; once they may, the command to run on such a machine, and what
// was picked, on one page, where Let none join takes it back.
//
//     join            {token, tags_allowed, name_prefix} as the config has it, or null for off
//     tailnet, port   where a new machine dials serviceman (agent_url_of)
//
// Emits: saved, once the config says it; close
const join_form = {
    template: `
<article id="detail" class="ins">
    <template v-if="(kept !== null)">
        <div class="item-card dt-page">
            <div class="item-top">
                <h1 class="item-what dt-page-name"><name-cell :icon="JOIN_ICON" name="Machines may join" line="one started with the join token adds itself"/></h1>
                <state-pill tone="run" text="on"/>
                <span class="item-acts">
                    <span v-if="asking" class="dt-confirm">Let no machine add itself any more? The ones that joined stay. <button type="button" class="danger" :disabled="busy" @click="click_let_none_join">Let none join</button><button type="button" @click="asking = false">Cancel</button></span>
                    <button v-else type="button" class="danger" @click="asking = true">Let none join…</button>
                </span>
            </div>
        </div>
        <section ref="command" class="card ins-card join-command" tabindex="-1">
            <div class="ins-head">
                <h2><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 9l3 3-3 3M12 15h5"/></svg>Start the agent over there</h2>
                <span class="muted">one command, run there as yourself</span>
            </div>
            <div class="ins-dials">
                <label for="join-where">It dials</label>
                <input id="join-where" v-model.trim="where" class="sf-mono" inputmode="url" autocomplete="off" autocorrect="off" autocapitalize="none" spellcheck="false" aria-describedby="join-where-says">
                <p id="join-where-says" class="muted ins-hint">this serviceman, as a new machine reaches it: its tailscale name, a public address<template v-if="(kept.tags_allowed.length > 0)">; leave out each <code>--tag</code> that machine is not</template></p>
            </div>
            <snip :text="command" :secret="kept.token" prompt primary/>
            <ul class="ins-facts">
                <li v-for="fact of facts" :key="fact"><svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><path d="M5 12l5 5 9-10"/></svg>{{ fact }}</li>
            </ul>
        </section>
    </template>
    <step-frame :title="((kept === null) ? 'Let machines join' : '')" :steps="steps" :step="step" :mode="mode_now" :switchable="(kept === null)" :can_next="step_ok.ok" :next_title="step_ok.why" :can_create="((kept === null) || changed)" :busy="busy" busy_label="Saving…" :create_label="((kept === null) ? 'Let them join' : 'Save')" @step="step_go" @mode="mode = $event" @typed="report('', false)" @cancel="$emit('close')" @create="save">
        <template #tags>
            <div class="sf-field">
                <label for="join-tags">Tags it may claim</label>
                <input id="join-tags" v-model.trim="tags" class="sf-mono" :class="{wrong: (tags_said !== '')}" placeholder="gpu, eu" autocomplete="off" autocorrect="off" autocapitalize="none" spellcheck="false" aria-describedby="join-tags-says" @keydown.enter.prevent="keydown_enter">
                <p v-if="(tags_said !== '')" id="join-tags-says" class="sf-hint bad">{{ tags_said }}</p>
                <p v-else id="join-tags-says" class="sf-hint">A machine says what it is with <code>--tag</code>, and a service that asks for <code>#{{ tags_list[0] || 'gpu' }}</code> may run there. Only the tags here are honoured; any other is dropped, and written to the log.</p>
            </div>
        </template>
        <template #name>
            <div class="sf-field">
                <label for="join-prefix">Before its own name</label>
                <input id="join-prefix" v-model.trim="prefix" class="sf-mono" :class="{wrong: (prefix_said !== '')}" :placeholder="DEFAULT_PREFIX" autocomplete="off" autocorrect="off" autocapitalize="none" spellcheck="false" aria-describedby="join-prefix-says" @keydown.enter.prevent="keydown_enter">
                <p v-if="(prefix_said !== '')" id="join-prefix-says" class="sf-hint bad">{{ prefix_said }}</p>
                <p v-else id="join-prefix-says" class="sf-hint">One that calls itself <code>box-17</code> is <code>{{ prefix_now }}box-17</code> here.</p>
            </div>
            <p v-if="(kept === null)" class="sf-info"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/></svg><span>One token is made for all of them, the password of the fleet: whoever holds it gets a machine in, and the work that goes with it. Then the command to run on such a machine is here.</span></p>
        </template>
        <template #token>
            <div class="sf-field">
                <span class="sf-label-row">
                    <label for="join-token">Join token</label>
                    <span class="join-token-acts">
                        <button type="button" class="link" @click="click_another_one">Another one</button>
                        <button type="button" class="link" :aria-pressed="shown" aria-label="Show the token" @click="click_show">{{ shown ? 'Hide' : 'Show' }}</button>
                    </span>
                </span>
                <input id="join-token" v-model.trim="token" class="sf-mono" :class="{wrong: (token_said !== '')}" :type="(shown ? 'text' : 'password')" autocomplete="off" autocorrect="off" autocapitalize="none" spellcheck="false" aria-describedby="join-token-says" @keydown.enter.prevent="keydown_enter">
                <p v-if="(token_said !== '')" id="join-token-says" class="sf-hint bad">{{ token_said }}</p>
                <p v-else id="join-token-says" class="sf-hint">The password of the fleet: whoever holds it gets a machine in, and the work that goes with it. The machines that joined have tokens of their own: another one here stops none of them.</p>
            </div>
        </template>
        <template #summary>
            <p class="sum-line"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M3 12V4h8l10 10-8 8z"/><circle cx="7.5" cy="8.5" r="1.5"/></svg><span>{{ tags_line }}</span></p>
            <p class="sum-line"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="3" y="4" width="18" height="7" rx="1.5"/><rect x="3" y="13" width="18" height="7" rx="1.5"/><path d="M7 7.5h.01M7 16.5h.01"/></svg><span>named <code>{{ prefix_now }}…</code></span></p>
            <p class="sum-line"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="5" y="10" width="14" height="10" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/></svg><span>{{ token_line }}</span></p>
        </template>
        <template #note>
            <span :class="(bad ? 'bad' : 'muted')" role="status">{{ note }}</span>
        </template>
    </step-frame>
</article>
`,
    components: {'name-cell': name_cell, snip: snippet, 'state-pill': state_pill, 'step-frame': step_frame},
    props: ['join', 'tailnet', 'port'],
    emits: ['close', 'saved'],
    data: function () {
        const join = ((this.join === undefined) || (this.join === null)) ? null : this.join;
        return {
            DEFAULT_PREFIX,
            JOIN_ICON,
            // The block as the config has it, null while no machine may join
            kept: (join === null) ? null : {token: join.token, tags_allowed: join.tags_allowed || [], name_prefix: join.name_prefix || DEFAULT_PREFIX},
            tags: (join === null) ? '' : (join.tags_allowed || []).join(', '),
            prefix: (join === null) ? DEFAULT_PREFIX : join.name_prefix || DEFAULT_PREFIX,
            token: (join === null) ? token_make() : join.token,
            // The token as it is, not in dots
            shown: false,
            where: agent_url_of(this.tailnet, this.port),
            // Let none join…, asked once more
            asking: false,
            step: 0,
            mode: 'steps',
            note: '',
            bad: false,
            busy: false,
        };
    },
    computed: {
        mode_now: function () {
            return (this.kept === null) ? this.mode : 'page';
        },
        // The tags typed, each once; the # a service writes before one is no part of it
        tags_list: function () {
            const typed = this.tags.toLowerCase().split(/[\s,]+/).map(v => v.replace(/^#/, ''));
            return [...new Set(typed)].filter(v => (v !== ''));
        },
        prefix_now: function () {
            return (this.prefix === '') ? DEFAULT_PREFIX : this.prefix.toLowerCase();
        },
        tags_said: function () {
            const wrong = this.tags_list.find(v => (RE_WORD.test(v) === false));
            return (wrong === undefined) ? '' : `${wrong} is no tag: ${WORD_RULE}`;
        },
        prefix_said: function () {
            return RE_WORD.test(this.prefix_now) ? '' : `${this.prefix_now} starts no name: ${WORD_RULE}`;
        },
        token_said: function () {
            return (this.token.length < SHORTEST_TOKEN) ? `At least ${SHORTEST_TOKEN} characters: Another one makes a good one` : '';
        },
        tags_line: function () {
            return (this.tags_list.length === 0) ? 'no tag of its own is honoured' : `may be ${this.tags_list.map(v => `#${v}`).join(' ')}`;
        },
        token_line: function () {
            if (this.kept === null) {
                return 'one token for all of them, made here';
            }
            return (this.token === this.kept.token) ? 'the token stays as it is' : 'another token: the one before lets no machine in';
        },
        // The `join` block of what is typed
        written: function () {
            return {token: this.token, tags_allowed: this.tags_list, name_prefix: this.prefix_now};
        },
        changed: function () {
            return (this.kept !== null) && ((this.kept.token !== this.token) || (same_claims(this.kept, this.written) === false));
        },
        steps: function () {
            const out = [
                {key: 'tags', name: 'Tags', question: 'What may such a machine say it is?', says: 'Optional: with no tag it joins all the same.', answer: (this.tags_said !== '') ? '' : (this.tags_list.join(', ') || 'no tags')},
                {key: 'name', name: 'Name', question: 'What is it called here?', says: '', answer: (this.prefix_said === '') ? `${this.prefix_now}…` : ''},
            ];
            if (this.kept !== null) {
                out.push({key: 'token', name: 'Token', question: 'What lets it in?', says: '', answer: (this.token_said === '') ? 'its token' : ''});
            }
            return out;
        },
        // What is still wrong, by its step, in their order
        waits: function () {
            const found = [{key: 'tags', text: this.tags_said}, {key: 'name', text: this.prefix_said}, {key: 'token', text: this.token_said}];
            return found.filter(v => (v.text !== ''));
        },
        step_ok: function () {
            const key = this.steps[this.step].key;
            const why = this.waits.find(v => (this.mode_now === 'page') || (v.key === key));
            return (why === undefined) ? {ok: true, why: ''} : {ok: false, why: why.text};
        },
        // What is written down is what a machine meets: the command follows the config, not what
        // is being typed
        command: function () {
            const tags = this.kept.tags_allowed.map(v => ` --tag ${v}`).join('');
            return `curl -fsSL ${this.where}/api/v1/install.sh | sh -s -- --token ${this.kept.token}${tags}`;
        },
        facts: function () {
            return ['needs node', `named ${this.kept.name_prefix}… after its own name`, 'handed a token of its own, kept beside it'];
        },
    },
    methods: {
        step_go: function (index) {
            if ((index > this.step) && (this.step_ok.ok === false)) {
                return;
            }
            this.report('', false);
            this.step = index;
        },
        click_show: function () {
            this.shown = (this.shown === false);
        },
        click_another_one: function () {
            this.token = token_make();
            this.report('', false);
        },
        // Enter in a box is Next, and Save where there is no next
        keydown_enter: function () {
            if ((this.mode_now === 'steps') && (this.step < (this.steps.length - 1))) {
                this.step_go(this.step + 1);
                return;
            }
            if ((this.kept === null) || this.changed) {
                this.save();
            }
        },
        save: async function () {
            if (this.waits.length > 0) {
                this.report(this.waits[0].text, true);
                this.step = this.steps.findIndex(v => (v.key === this.waits[0].key));
                return;
            }
            const was_off = (this.kept === null);
            const join = this.written;
            if ((await this.write(join)) === false) {
                return;
            }
            Object.assign(this, {kept: join, tags: join.tags_allowed.join(', '), prefix: join.name_prefix, step: 0});
            this.report(was_off ? '' : 'saved', false);
            this.$emit('saved');
            // The command is what is wanted next: the keys go to its card
            if (was_off) {
                await this.$nextTick();
                this.$refs.command.focus();
            }
        },
        // What was picked stays in the form, for the day they may join again, with another token
        click_let_none_join: async function () {
            if ((await this.write(null)) === false) {
                this.asking = false;
                return;
            }
            Object.assign(this, {kept: null, token: token_make(), shown: false, asking: false, step: 0, mode: 'steps'});
            this.report('no machine can add itself now', false);
            this.$emit('saved');
        },
        // Whether the config says it now; when it does not, the note says why
        write: async function (join) {
            if (this.busy) {
                return false;
            }
            this.busy = true;
            this.report('', false);
            try {
                const answer = await fetch('/api/v1/join', {method: 'POST', body: JSON.stringify({join})});
                if (answer.ok) {
                    return true;
                }
                this.report((await answer.json().catch(() => ({}))).error || `serviceman answered ${answer.status}`, true);
                return false;
            }
            catch {
                this.report('the answer never came back: checking whether it was written…', false);
                const landed = await settled(async () => same_claims((await state_read()).join, join));
                if (landed === false) {
                    this.report('serviceman is not answering', true);
                }
                return landed;
            }
            finally {
                this.busy = false;
            }
        },
        report: function (note, bad) {
            this.note = note;
            this.bad = bad;
        },
    },
};

// Whether two `join` blocks let the same in, their tokens aside: the status tells no token
function same_claims(left, right)
{
    if ((left === null) || (right === null)) {
        return left === right;
    }
    return (left.name_prefix === right.name_prefix) && (left.tags_allowed.join(' ') === right.tags_allowed.join(' '));
}

// The same thing openssl rand -hex 32 gives you, made here so the token never travels
function token_make()
{
    const bytes = crypto.getRandomValues(new Uint8Array(TOKEN_BYTES));
    return Array.from(bytes).map(v => v.toString(16).padStart(2, '0')).join('');
}

export default join_form;
