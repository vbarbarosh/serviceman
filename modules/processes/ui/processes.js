import format_bytes from '../../format_bytes.js';
import items_view from '../../items_view.js';
import page_under from '../../page_under.js';
import read_repeat from '../../read_repeat.js';

// Everything running on one machine, as a tree, for a web page. The host gives the API, a GET
// that answers {items, commands, cpu_window_ms}, the colours and its usual classes: list-tools,
// list-right, seg, load, meter, muted, bad, link; its list is the page's items-view, drawn as the
// manifest's columns say, imported from the page beside it.

// The first of the processes one started, on its page; init and systemd start hundreds
const CHILDREN_SHOWN = 20;

// How often the list is read again while it is looked at
const READ_EVERY_MS = 5000;

// Everything running on a machine, as the tree it is: a process sits under the one that
// started it, and its mark folds the branch away. A click on a process goes to its own page:
// its full command and every number, which a row has no room for, the one that started it and
// the ones it started, each a click away. ps is run over there when the pane opens, when Refresh
// is pressed, and every few seconds while the page is looked at. A table this long read all day
// would be a machine talking about itself, and a tree that moves under the hand is one nobody can
// read: so a browser tab out of sight reads nothing, and the rows a hand is on stay where they are
// while their numbers go on.
const processes = {
    template: `
<article class="procs-pane">
    <items-view ref="list" live :base="base" module="processes" :offline="offline" :connected_at="connected_at" :name_of="program_of" :says_of="(v => ({text: v.command, tone: ''}))" gone="It has ended: these are its last numbers." @answer="answer_read">
        <template #cell-command="{item, more}"><code>{{ (more ? program_of(item) : item.command) }}</code></template>
        <template #details="{item}">
            <div>
                <dt>Started by</dt>
                <dd>
                    <button v-if="(parent_of(item) !== null)" type="button" class="link" @click="process_open(parent_of(item))">{{ program_of(parent_of(item)) }}</button>
                    <template v-else>{{ ((item.ppid === 0) ? 'the kernel' : 'a process that is gone') }}</template>
                    <span v-if="(item.ppid > 0)" class="muted"> pid {{ item.ppid }}</span>
                </dd>
            </div>
            <div class="wide">
                <dt>Command</dt>
                <dd><code class="proc-command">{{ item.command }}</code></dd>
            </div>
            <div v-if="(children_of(item).length > 0)" class="wide">
                <dt>It started {{ children_of(item).length }} {{ plural(children_of(item).length, 'process', 'processes') }}</dt>
                <dd class="proc-children">
                    <span v-for="child of children_of(item).slice(0, CHILDREN_SHOWN)" :key="child.pid"><button type="button" class="link" :title="child.command" @click="process_open(child)">{{ program_of(child) }}</button> <span class="muted">{{ child.pid }}</span></span>
                    <span v-if="(children_of(item).length > CHILDREN_SHOWN)" class="muted">and {{ children_of(item).length - CHILDREN_SHOWN }} more, under it in the tree</span>
                </dd>
            </div>
        </template>
        <template #foot="{items, matches}">
            <div v-if="(items.length > 0)" class="procs-summary">
                <span>{{ items.length }} {{ plural(items.length, 'process', 'processes') }}</span>
                <span>{{ users_of(items) }} {{ plural(users_of(items), 'user', 'users') }}</span>
                <span :title="cpu_title">CPU {{ cpu_share(items) }}% of {{ cores }} {{ plural(cores, 'core', 'cores') }}<template v-if="(window_ms === null)"> · lifetime averages</template></span>
                <span>RSS {{ format_bytes(rss_of(items)) }}</span>
                <span v-if="(matches !== null)">{{ matches }} {{ plural(matches, 'match', 'matches') }}</span>
            </div>
        </template>
    </items-view>
</article>
`,
    components: {'items-view': items_view},
    props: {
        base: {type: String, required: true},
        offline: {type: Boolean, default: false},
        // Changes each time the machine dials back in, so a read that failed while it was
        // away is read again
        connected_at: {type: Number, default: null},
        // How many cores the machine has: the processes' CPU together is a share of them all
        cores: {type: Number, default: 1},
    },
    data: function () {
        // items_now: the processes as last read, for the one whose page is open
        return {CHILDREN_SHOWN, window_ms: null, items_now: []};
    },
    computed: {
        cpu_title: function () {
            if (this.window_ms === null) {
                return 'This agent is older and reports what ps does: each process\'s average over its whole life.';
            }
            return `What each process used over the ${this.window_ms} ms before the list was read; 100% is one whole core.`;
        },
    },
    methods: {
        format_bytes,
        plural,
        program_of,
        parent_of: function (item) {
            return this.items_now.find(v => v.pid === item.ppid) || null;
        },
        children_of: function (item) {
            return this.items_now.filter(v => v.ppid === item.pid);
        },
        process_open: function (item) {
            page_under.open([String(item.pid)], program_of(item));
        },
        answer_read: function (outcome) {
            this.window_ms = (outcome.cpu_window_ms === undefined) ? null : outcome.cpu_window_ms;
            this.items_now = outcome.items;
        },
        users_of: function (items) {
            return new Set(items.map(v => v.user)).size;
        },
        // Each process is a share of one core, as top shows it; together they are a share of
        // all the machine has
        cpu_share: function (items) {
            return Math.min(100, Math.round(items.reduce((sum, item) => sum + item.cpu, 0)/this.cores));
        },
        rss_of: function (items) {
            return items.reduce((sum, item) => sum + item.rss, 0);
        },
    },
    mounted: function () {
        this.repeat_stop = read_repeat(READ_EVERY_MS, () => this.$refs.list.read_again());
    },
    beforeUnmount: function () {
        this.repeat_stop();
    },
};

// What a process is called: its program, with no folder and no arguments; a kernel thread's
// name, in its brackets, whole
function program_of(item)
{
    const first = item.command.split(' ')[0];
    return first.startsWith('[') ? first : first.replace(/:$/, '').split('/').pop();
}

function plural(count, one, many)
{
    return (count === 1) ? one : many;
}

export default processes;
