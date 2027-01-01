import packages from 'packages/packages.js';

// The packages of one machine, through the Packages module: its API is this host's
// /api/v1/remotes/<name>/packages, where the machine's agent runs dpkg and a dry-run upgrade. A
// machine not seen yet, or one whose agent is older than the list, gets a note here instead.
const remote_packages = {
    template: `
<article v-if="(view.machine === null)" id="detail" class="list">
    <p class="muted">Not connected</p>
</article>
<article v-else-if="(able === false)" id="detail" class="list">
    <p class="muted">Agent too old</p>
</article>
<packages v-else id="detail" class="list" :base="base" :offline="(view.phase !== 'online')" :connected_at="view.connected_at"/>
`,
    components: {packages},
    props: ['view'],
    computed: {
        base: function () {
            return `/api/v1/remotes/${encodeURIComponent(this.view.name)}/packages`;
        },
        // An old agent updates itself while this pane is open; the list then opens by itself
        able: function () {
            const machine = this.view.machine;
            return (machine !== null) && (machine.can !== null) && machine.can.includes('package_list');
        },
    },
};

export default remote_packages;
