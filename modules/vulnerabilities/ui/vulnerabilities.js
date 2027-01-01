import items_view from '../../items_view.js';

// The critical CVEs of one machine, for a web page. The host gives the API, a GET that answers
// {at, reason, codename, kernel, list, items}, the colours and its usual classes: card, chip,
// tag, muted, bad; its list is the page's items-view, drawn as the manifest's columns say,
// imported from the page beside it.

// Every critical CVE that hits the machine as Ubuntu's own list says it, what can be mended
// first: the CVE (its link opens Ubuntu's page of it), its score, what it hits, what mends it,
// whether it is new. A click on a row goes to its own page: Ubuntu's stopgap where it gives one,
// and what the CVE is (a kernel's is its whole commit message).
const vulnerabilities = {
    template: `
<article class="vulnerabilities">
    <items-view :base="base" module="vulnerabilities" :offline="offline" :connected_at="connected_at" :filter="shown" :filter_name="show" reading="Loading…" :empty="empty" @answer="answer_read">
        <template #tools="{items, known}">
            <span class="dt-chips">
                <button v-for="chip of chips_of(items)" :key="chip.value" type="button" class="chip" :class="{on: (chip.value === show)}" :title="chip.title" @click="show = chip.value">
                    {{ chip.label }}
                    <span v-if="known" class="muted">{{ chip.count }}</span>
                </button>
            </span>
        </template>
        <template #foot="{items}">
            <template v-if="((reason === null) && (list_line !== ''))"><span v-if="(items.length > 0)">{{ summary_of(items) }}</span><span>{{ list_line }}</span></template>
        </template>
        <template #cell-id="{item, more}">
            <code v-if="more">{{ item.id }}</code>
            <a v-else :href="item.url" target="_blank" rel="noopener" title="ubuntu.com"><code>{{ item.id }}</code></a>
            <span v-if="item.new" class="tag vulnerability-new">new</span>
        </template>
        <template #cell-score="{item}">
            <span :class="{bad: ((item.score !== null) && (item.score >= 9))}">{{ ((item.score === null) ? '—' : item.score) }}</span>
        </template>
        <template #cell-fix="{item, more}">
            <span :class="{muted: (fixable(item) === false), 'vulnerability-fix': (more === false)}" :title="(more ? null : item.fix)">{{ item.fix }}</span>
        </template>
        <template #page="{item}">
            <div v-if="(item.stopgap !== null)" class="card">
                <div class="card-head"><h2>Mitigation</h2></div>
                <div class="card-body vulnerability-text">{{ item.stopgap }}</div>
            </div>
            <div class="card">
                <div class="card-head"><h2>Description</h2><a :href="item.url" target="_blank" rel="noopener">ubuntu.com ↗</a></div>
                <div v-if="(item.description !== null)" class="card-body vulnerability-text">{{ item.description }}</div>
                <p v-else class="card-body muted">No details</p>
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
    },
    data: function () {
        return {show: 'all', reason: null, list_line: ''};
    },
    computed: {
        empty: function () {
            return (this.reason === null) ? 'No critical CVEs' : `Not checked: ${this.reason}`;
        },
    },
    methods: {
        fixable,
        answer_read: function (outcome) {
            this.reason = (outcome.reason === undefined) ? null : outcome.reason;
            this.list_line = list_line_of(outcome);
        },
        // What the chip on now lets through
        shown: function (item) {
            const show = this.show;
            return (show === 'all') || ((show === 'fix') && fixable(item)) || ((show === 'wait') && (fixable(item) === false)) || ((show === 'new') && item.new);
        },
        // No chips where there is nothing to narrow
        chips_of: function (items) {
            if (items.length === 0) {
                return [];
            }
            const out = [{value: 'all', label: 'All', count: items.length, title: ''}];
            const fix = items.filter(fixable).length;
            if (fix > 0) {
                out.push({value: 'fix', label: 'Fix available', count: fix, title: 'Install updates or restart into the fixed kernel'});
            }
            const wait = items.length - fix;
            if (wait > 0) {
                out.push({value: 'wait', label: 'No fix', count: wait, title: 'None from Ubuntu, or Ubuntu Pro only'});
            }
            const fresh = items.filter(v => v.new).length;
            if (fresh > 0) {
                out.push({value: 'new', label: 'New', count: fresh, title: ''});
            }
            return out;
        },
        summary_of: function (items) {
            const fix = items.filter(fixable).length;
            return `${items.length} critical ${(items.length === 1) ? 'CVE' : 'CVEs'}, ${fix} fixable`;
        },
    },
};

function fixable(item)
{
    return (item.state === 'fix_out') || (item.state === 'restart');
}

// Which of Ubuntu's lists it was held against
function list_line_of(outcome)
{
    if ((outcome.list === null) || (outcome.list === undefined) || (outcome.codename === null)) {
        return '';
    }
    const written = (outcome.list.generated === null) ? '' : `, ${outcome.list.generated.replace('T', ' ').slice(0, 16)} UTC`;
    return `Ubuntu list ${outcome.codename}${written}; kernel ${outcome.kernel}`;
}

export default vulnerabilities;
