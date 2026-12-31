import control_call from './control_call.js';
import format_bytes from './format_bytes.js';
import format_ms from './format_ms.js';
import format_ms_ago from './format_ms_ago.js';
import page_under from './page_under.js';
import snippet from './snippet.js';
import token_recording from './token_recording.js';

// How often one still going on is read again
const EVERY_MS = 2000;

// The rest of the page of one use of a token: the recording of a terminal it joined
// (token_recording), everything its history has of it, a line each, and how to find what
// serviceman did for it in its own log. Read as the page opens, and again while it is going on. A
// line entered in a terminal has the recording of it too, opened at that line.
//
//     token_id    whose use it is
//     use         the use, as its row has it: times, how many the same it stands for
//
// Emits: read(use), each time it was read again
const token_use_page = {
    template: `
<token-recording v-if="is_terminal" :token_id="token_id" :use="use"/>
<div class="card dt-page tu-use">
    <dl class="ask-rows">
        <template v-for="row of rows" :key="row.name">
            <dt>{{ row.name }}</dt>
            <dd :class="{bad: row.bad, mono: row.mono}">{{ row.text }}<span v-if="row.more" class="muted"> · {{ row.more }}</span><button v-if="row.opens" type="button" class="link tu-opens" @click="click_open(row.opens)">Open all of it</button></dd>
        </template>
    </dl>
</div>
<div v-if="(log !== null)" class="card">
    <div class="card-head"><h2>In serviceman's log</h2></div>
    <div class="card-body">
        <p class="muted">What serviceman did for it is under its group, <code>{{ use.group }}</code>:</p>
        <snippet :text="('grep ' + use.group + ' ' + log)" prompt/>
    </div>
</div>
`,
    components: {snippet, 'token-recording': token_recording},
    props: {
        token_id: {type: String, required: true},
        use: {type: Object, required: true},
    },
    emits: ['read'],
    data: function () {
        return {log: null, timer: null};
    },
    computed: {
        // Whether it joined a terminal, or is a line entered in one
        is_terminal: function () {
            return ['terminals', 'terminals_fenced'].includes(this.use.right) && (this.use.upgrade !== null);
        },
        // What there is to say of it, a line each: {name, text, more, bad, mono, opens}, `opens`
        // the id of another use, whose page it leads to
        rows: function () {
            const use = this.use;
            if (typeof use.terminal === 'string') {
                return line_rows(use);
            }
            const rows = [
                {name: 'Request', text: `${(use.upgrade === null) ? use.method : 'WebSocket'} ${use.path}`, mono: true},
                {name: 'Asked', text: asked_said(use.asked), mono: true},
                {name: 'Machine', text: use.remote},
                {name: 'With the right', text: use.right},
                {name: 'Answer', text: answer_said(use), bad: ['failed', 'refused'].includes(use.outcome)},
                {name: 'Ended', text: use.cut},
                {name: 'When', text: when_said(use.at), more: format_ms_ago(Date.now() - Date.parse(use.at))},
                {name: 'Took', text: (use.ms === null) ? null : format_ms(use.ms), more: (use.outcome === 'open') ? 'so far' : exactly(use.ms, 1000, 'ms')},
                {name: 'Sent', text: (use.in === null) ? null : format_bytes(use.in), more: exactly(use.in, 1024, 'bytes')},
                {name: 'Got back', text: (use.out === null) ? null : format_bytes(use.out), more: exactly(use.out, 1024, 'bytes')},
                {name: 'From', text: use.from},
                {name: 'Program', text: use.agent},
                {name: 'The same', text: (use.times > 1) ? `${use.times.toLocaleString('en-US')} times, from ${when_said(use.since)} to ${when_said(use.at)}` : null},
            ];
            return rows.filter(v => (v.text !== null));
        },
    },
    methods: {
        // The page of another use of the same token, a step back from this one
        click_open: function (id) {
            page_under.back_to(page_under.at.slice(0, -1).concat([id]));
        },
        read: async function () {
            try {
                const body = await control_call(`/api/v1/tokens/${this.token_id}/uses/${this.use.id}`, 'GET');
                this.log = (body.use.group === null) ? null : body.log;
                this.$emit('read', body.use);
            }
            catch {
                // The row says what it has; it is read again when the page opens again
            }
        },
    },
    created: function () {
        this.read();
        this.timer = setInterval(() => ((this.use.outcome === 'open') ? this.read() : null), EVERY_MS);
    },
    unmounted: function () {
        clearInterval(this.timer);
    },
};

// What there is to say of a line entered in a terminal: how it was asked is the terminal's to say
function line_rows(use)
{
    const rows = [
        {name: 'Entered', text: use.what, mono: true},
        {name: 'In the terminal', text: use.asked.term, opens: use.terminal},
        {name: 'Machine', text: use.remote},
        {name: 'When', text: when_said(use.at), more: format_ms_ago(Date.now() - Date.parse(use.at))},
        {name: 'From', text: use.from},
        {name: 'Program', text: use.agent},
    ];
    return rows.filter(v => (v.text !== null));
}

function when_said(at)
{
    const date = new Date(at);
    const clock = [date.getHours(), date.getMinutes(), date.getSeconds()].map(v => String(v).padStart(2, '0')).join(':');
    return `${date.getDate()} ${date.toLocaleString('en', {month: 'long'})} ${date.getFullYear()}, ${clock}.${String(date.getMilliseconds()).padStart(3, '0')}`;
}

// A number that its short form rounds, in full: 2.0KB is 2,041 bytes
function exactly(count, rounds_from, unit)
{
    return (count >= rounds_from) ? `${count.toLocaleString('en-US')} ${unit}` : '';
}

// The fields of its body the history keeps, a line each, and a line for each thing of a list. An
// env is kept by its names, without the values (token_use_asked).
function asked_said(asked)
{
    if (asked === null) {
        return null;
    }
    return Object.keys(asked).map(function (name) {
        const value = asked[name];
        if ((name === 'env') && Array.isArray(value)) {
            return `env: ${value.map(v => `${v}=***`).join(' ')}`;
        }
        if (Array.isArray(value) && value.some(v => (typeof v === 'object'))) {
            return [`${name}:`].concat(value.map(v => `    ${JSON.stringify(v)}`)).join('\n');
        }
        return `${name}: ${(typeof value === 'string') ? value : JSON.stringify(value)}`;
    }).join('\n');
}

function answer_said(use)
{
    if (use.outcome === 'open') {
        return 'going on';
    }
    const status = ((use.upgrade !== null) && (use.outcome === 'ok')) ? 'joined' : use.status;
    return [status, use.error].filter(v => (v !== null)).join(': ') || 'none';
}

export default token_use_page;
