// The rest of a load test's run on its page: why it did not run, what k6 complained of, and its
// log: the last lines while it goes, then the whole of it, asked for once it is kept.
//
//     run    the run, as the status has it
const load_run_page = {
    template: `
<div v-if="has_notes" class="card lt-notes">
    <p v-if="(run.error !== null)" class="bad">{{ run.error }}</p>
    <p v-for="note of (run.said || [])" :key="note.text" class="muted">{{ note.count.toLocaleString() }} {{ (note.users ? ((note.count === 1) ? 'user:' : 'users:') : '×') }} {{ note.text }}</p>
</div>
<div v-if="((run.log_kept === true) || (run.lines.length > 0))" class="card">
    <div class="card-head"><h2>Log</h2></div>
    <div class="card-body">
        <pre v-if="(run.ended_at === null)" class="lt-lines">{{ run.lines.slice(-12).join('\\n') }}</pre>
        <p v-else-if="(log === null)" :class="(bad ? 'bad' : 'muted')"><span v-if="(bad === false)" class="spin"/>{{ note }}</p>
        <pre v-else ref="log" class="lt-lines lt-log">{{ log }}</pre>
    </div>
</div>
`,
    props: {
        run: {type: Object, required: true},
    },
    data: function () {
        return {log: null, note: 'Loading…', bad: false};
    },
    computed: {
        has_notes: function () {
            return (this.run.error !== null) || ((this.run.said !== undefined) && (this.run.said.length > 0));
        },
    },
    watch: {
        // It ended while its page was open
        'run.log_kept': function (kept) {
            if (kept) {
                this.log_read();
            }
        },
    },
    methods: {
        log_read: async function () {
            try {
                const answer = await fetch(`/api/v1/load-test-runs/${this.run.id}/log`, {cache: 'no-store'});
                if (answer.ok) {
                    this.log = await answer.text();
                    // Opened at its end, where k6's summary is
                    await this.$nextTick();
                    this.$refs.log.scrollTop = this.$refs.log.scrollHeight;
                    return;
                }
                this.note = `Failed to load the log: ${(await answer.json()).error}`;
            }
            catch {
                this.note = 'Failed to load the log: no response';
            }
            this.bad = true;
        },
    },
    created: function () {
        if (this.run.log_kept === true) {
            this.log_read();
        }
    },
};

export default load_run_page;
