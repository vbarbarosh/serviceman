import form_icons from './form_icons.js';
import step_frame from './step_frame.js';

// The first word of the name of every wall made for a team: a service called so is listed on
// Authwall from the start
const PREFIX = 'authwall-';
// A service's name, as the config takes it
const RE_NAME = /^[a-z0-9][a-z0-9_-]*$/;
const RE_EMAIL = /^[^\s@]+@[^\s@]+$/;
const NAME_MAX = 63;

// A wall for another team, step by step: the team and the name of the service its wall is, then
// the first of its users. It is made as a copy of a wall there is, its users its own (wall_copy
// on the server).
//
//     base     the wall it is a copy of, by name
//     names    the name of every service: no two alike
//
// Emits: made(name), once it is there; cancel
const wall_form = {
    template: `
<step-frame title="New authwall" :steps="steps" :step="step" :mode="mode" :can_next="step_ok.ok" :next_title="step_ok.why" :busy="busy" busy_label="Creating…" create_label="Create" @step="step_go" @mode="mode = $event" @typed="note = ''" @cancel="$emit('cancel')" @create="save">
    <template #team>
        <div class="sf-fields">
            <div class="sf-field">
                <label for="wall-team">Team</label>
                <input id="wall-team" ref="team" v-model.trim="team" placeholder="team A" maxlength="60" autocomplete="off" @keydown.enter.prevent="keydown_enter">
            </div>
            <div class="sf-field">
                <label for="wall-name">Name</label>
                <input id="wall-name" v-model.trim="name" class="sf-mono" :class="{wrong: (name_said !== '')}" :placeholder="(PREFIX + 'team-a')" :maxlength="NAME_MAX" autocomplete="off" autocorrect="off" autocapitalize="none" spellcheck="false" aria-describedby="wall-name-says" @input="named = true" @keydown.enter.prevent="keydown_enter">
                <p v-if="(name_said !== '')" id="wall-name-says" class="sf-hint bad">{{ name_said }}</p>
                <p v-else id="wall-name-says" class="sf-hint">Starts with <code>{{ PREFIX }}</code></p>
            </div>
        </div>
    </template>
    <template #user>
        <div class="sf-fields">
            <div class="sf-field">
                <label for="wall-user">Name</label>
                <input id="wall-user" v-model.trim="username" placeholder="ann" autocomplete="off" autocorrect="off" autocapitalize="none" spellcheck="false" @keydown.enter.prevent="keydown_enter">
            </div>
            <div class="sf-field">
                <label for="wall-email">Email</label>
                <input id="wall-email" v-model.trim="email" type="email" placeholder="ann@example.com" autocomplete="off" autocorrect="off" autocapitalize="none" spellcheck="false" aria-describedby="wall-email-says" @keydown.enter.prevent="keydown_enter">
                <p id="wall-email-says" class="sf-hint">Name or email. Without a user nobody can sign in until one signs up</p>
            </div>
            <div class="sf-field">
                <span class="sf-label-row">
                    <label for="wall-password">Password</label>
                    <button type="button" class="link" :aria-pressed="shown" aria-label="Show the password" data-words="Show Hide" @click="click_show">{{ shown ? 'Hide' : 'Show' }}</button>
                </span>
                <input id="wall-password" v-model="password" :type="(shown ? 'text' : 'password')" autocomplete="new-password" spellcheck="false" @keydown.enter.prevent="keydown_enter">
            </div>
        </div>
    </template>
    <template #summary>
        <p v-for="row of sum_rows" :key="row.name" class="sum-line"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true" v-html="row.icon"/><span class="sum-name">{{ row.name }}</span><span :class="{mono: row.mono}">{{ row.value }}</span></p>
    </template>
    <template #note>
        <span class="bad" role="status">{{ note }}</span>
    </template>
</step-frame>
`,
    components: {'step-frame': step_frame},
    props: {
        base: {type: String, required: true},
        names: {type: Array, required: true},
    },
    emits: ['cancel', 'made'],
    data: function () {
        // named: the name was typed by hand, and follows the team no more
        // shown: the password as it is, not in dots
        return {PREFIX, NAME_MAX, team: '', name: PREFIX, named: false, username: '', email: '', password: '', shown: false, step: 0, mode: 'steps', note: '', busy: false};
    },
    computed: {
        // Whether anything is typed after the word every wall's name starts with
        is_named: function () {
            return (this.name !== '') && (this.name !== PREFIX);
        },
        // Why no wall can be called so, or ''
        name_said: function () {
            if (this.is_named === false) {
                return '';
            }
            if ((RE_NAME.test(this.name) === false) || this.name.endsWith('-')) {
                return 'a-z 0-9 - _, no - at the end';
            }
            return this.names.includes(this.name) ? `${this.name} is taken` : '';
        },
        // The first user, as the summary and the step say who it is
        who: function () {
            return this.username || this.email;
        },
        steps: function () {
            return [
                {key: 'team', name: 'Team', answer: (this.is_named && (this.name_said === '')) ? this.name : ''},
                {key: 'user', name: 'First user', answer: this.waits.some(v => (v.key === 'user')) ? '' : this.who},
            ];
        },
        // What one page comes to, a value a line: [{name, icon, value, mono}]
        sum_rows: function () {
            return [
                {name: 'Name', icon: form_icons.lock, value: this.is_named ? this.name : 'no name', mono: this.is_named},
                {name: 'Clone of', icon: form_icons.service, value: this.base, mono: true},
                {name: 'First user', icon: form_icons.user, value: this.who || 'none', mono: false},
            ];
        },
        // What is still missing or wrong, by its step, in their order
        waits: function () {
            const out = [];
            if (this.is_named === false) {
                out.push({key: 'team', text: 'Name required'});
            }
            else if (this.name_said !== '') {
                out.push({key: 'team', text: this.name_said});
            }
            if ((this.email !== '') && (RE_EMAIL.test(this.email) === false)) {
                out.push({key: 'user', text: 'Invalid email'});
            }
            else if ((this.who !== '') && (this.password === '')) {
                out.push({key: 'user', text: 'Password required'});
            }
            else if ((this.who === '') && (this.password !== '')) {
                out.push({key: 'user', text: 'Name or email required'});
            }
            return out;
        },
        step_ok: function () {
            const key = this.steps[this.step].key;
            const why = this.waits.find(v => (this.mode === 'page') || (v.key === key));
            return (why === undefined) ? {ok: true, why: ''} : {ok: false, why: why.text};
        },
    },
    watch: {
        // The name follows the team until it is typed by hand: team A is authwall-team-a
        team: function () {
            if (this.named === false) {
                this.name = name_from_team(this.team);
            }
        },
    },
    methods: {
        step_go: function (index) {
            if ((index > this.step) && (this.step_ok.ok === false)) {
                return;
            }
            this.note = '';
            this.step = index;
        },
        click_show: function () {
            this.shown = (this.shown === false);
        },
        // Enter in a box is Next, and Create where there is no next
        keydown_enter: function () {
            if ((this.mode === 'steps') && (this.step < (this.steps.length - 1))) {
                this.step_go(this.step + 1);
                return;
            }
            this.save();
        },
        save: async function () {
            if (this.busy) {
                return;
            }
            if (this.waits.length > 0) {
                this.note = this.waits[0].text;
                this.step = this.steps.findIndex(v => (v.key === this.waits[0].key));
                return;
            }
            const user = (this.who === '') ? null : {username: this.username, password: this.password, email: this.email};
            this.busy = true;
            this.note = '';
            try {
                const answer = await fetch('/api/v1/walls', {method: 'POST', body: JSON.stringify({from: this.base, name: this.name, title: this.team, user})});
                if (answer.ok === false) {
                    throw new Error((await answer.json().catch(() => ({}))).error || `HTTP ${answer.status}`);
                }
                this.$emit('made', this.name);
            }
            catch (error) {
                this.note = error.message;
            }
            this.busy = false;
        },
    },
    mounted: function () {
        this.$refs.team.focus({preventScroll: true});
    },
};

// team A is authwall-team-a: small letters, digits and dashes, as a service is named
function name_from_team(team)
{
    const slug = team.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+/, '').slice(0, NAME_MAX - PREFIX.length).replace(/-+$/, '');
    return `${PREFIX}${slug}`;
}

export default wall_form;
