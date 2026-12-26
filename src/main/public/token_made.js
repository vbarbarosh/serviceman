import secret_hidden from './secret_hidden.js';
import to_clipboard from './to_clipboard.js';

// A token just made, or given a new value by a rotation: the one time it can be copied, drawn as
// dots even so. As it is, as an agent's environment, and as a line that checks it.
//
//     label      what it is for
//     token      its value
//     rights     what it may do, by the rights' names
//     socket     the control socket's path, or null; port: the control port, asked without one
const token_made = {
    template: `
<div class="tk-made">
    <p><b>{{ label }}</b>: copy it now. Only its hash is kept, so it cannot be copied later.</p>
    <div class="tk-made-row">
        <code class="tk-hidden">{{ secret_hidden(token, token) }}</code>
        <button type="button" @click="copy('token', token)">{{ (copied === 'token') ? 'Copied' : 'Copy' }}</button>
    </div>
    <p>For an agent's box, as its environment:</p>
    <div class="tk-made-row">
        <code class="tk-hidden">{{ secret_hidden(env_line, token) }}</code>
        <button type="button" @click="copy('env', env_line)">{{ (copied === 'env') ? 'Copied' : 'Copy' }}</button>
    </div>
    <p>To check it, on the machine serviceman runs on:</p>
    <div class="tk-made-row">
        <code class="tk-hidden">{{ secret_hidden(check_line, token) }}</code>
        <button type="button" @click="copy('check', check_line)">{{ (copied === 'check') ? 'Copied' : 'Copy' }}</button>
    </div>
    <p class="muted">{{ check_says }}</p>
</div>
`,
    props: {
        label: {type: String, required: true},
        token: {type: String, required: true},
        rights: {type: Array, required: true},
        socket: {type: String, default: null},
        port: {type: Number, default: null},
    },
    data: function () {
        return {copied: ''};
    },
    computed: {
        env_line: function () {
            return `SERVICEMAN_TOKEN=${this.token}`;
        },
        // The status, asked through the socket when there is one, else the control port
        check_line: function () {
            const auth = `-H "Authorization: Bearer ${this.token}"`;
            if (this.socket !== null) {
                return `curl --unix-socket ${this.socket} ${auth} http://localhost/api/v1/status`;
            }
            return `curl ${auth} http://127.0.0.1:${this.port}/api/v1/status`;
        },
        // The answer that says it is good: one that may not read the status is refused by name
        check_says: function () {
            if (this.rights.includes('status')) {
                return 'It answers with the status.';
            }
            return `It has no right to the status, so a good one is answered: the token "${this.label}" may not read the status. A wrong one: the control door wants a token.`;
        },
    },
    watch: {
        token: function () {
            this.copied = '';
        },
    },
    methods: {
        secret_hidden,
        copy: async function (what, text) {
            if (await to_clipboard(text)) {
                this.copied = what;
            }
        },
    },
};

export default token_made;
