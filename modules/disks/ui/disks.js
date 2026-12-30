import disk_usage from './disk_usage.js';
import format_bytes from '../../format_bytes.js';
import items_view from '../../items_view.js';

// The disks of one machine, for a web page. The host gives the API, a GET that answers
// {items, commands}, the colours and its usual classes: list-tools, list-right, chip, meter,
// tag, muted, bad; its list is the page's items-view, drawn as the manifest's columns say,
// imported from the page beside it.

// Every filesystem of a machine: the room each has, and the files it may still hold. A disk
// out of inodes refuses new files with space to spare, so the two stand side by side. A click on
// one goes to its own page, where what takes its space is counted when asked.
const disks = {
    template: `
<article class="disks">
    <items-view ref="list" :base="base" module="disks" :offline="offline" :connected_at="connected_at" :filter="(show_all ? null : (v => v.disk))" :filter_name="(show_all ? 'all' : 'disks')" :row_class="v => ((v.disk === false) ? 'dim' : [])" :name_of="name_said" :says_of="(v => ({text: ('mounted at ' + v.mounts[0] + ' · ' + v.type + (v.encrypted ? ', encrypted' : '')), tone: ''}))" :step="step_of" empty="Nothing is mounted on this machine." none_shown="No disks of its own — everything mounted here is tmpfs, overlay or a loop image. The chip above shows them.">
        <template #tools="{items, known}">
            <b v-if="(summary_of(items) !== '')">{{ summary_of(items) }}</b>
            <span class="dt-chips"><button type="button" class="chip" :class="{on: show_all}" :aria-pressed="(show_all ? 'true' : 'false')" :title="(show_all ? 'Show the disks alone' : 'Show tmpfs, overlay and loop mounts too')" @click="show_all = (show_all === false)"><span class="chip-check" aria-hidden="true"></span>Everything mounted <span class="muted">{{ (known ? items.length : '') }}</span></button></span>
            <button v-if="items.some(v => v.disk)" type="button" title="Count what the folders of the main disk hold, biggest first" @click="usage_open(main_disk(items))">What takes the space</button>
        </template>
        <template #cell-mounts="{item, more}">
            <code>{{ item.mounts[0] }}</code>
            <div v-if="(item.mounts.length > 1)" class="muted" :title="item.mounts.slice(1).join(', ')">also at {{ (more ? item.mounts.slice(1).join(', ') : also_text(item.mounts)) }}</div>
            <div v-if="((item.key_of !== undefined) && (item.key_of !== null))" class="muted">holds the key of {{ item.key_of }}</div>
        </template>
        <template #cell-type="{item}">{{ item.type }}<span v-if="item.encrypted" class="tag disk-lock">encrypted</span></template>
        <template #actions="{item}">
            <button v-if="item.disk" type="button" title="Count what its folders hold, biggest first" @click="usage_open(item)">What takes it</button>
        </template>
        <template #page="{item}"><disk-usage v-if="(usage_device === item.device)" :key="item.device" :base="base" :disk="item" :files_at="files_at" :opened="usage_opened" @again="$refs.list.read()" @close="usage_close" @folder="$emit('folder', $event)" @opened="usage_opened = $event"/></template>
    </items-view>
</article>
`,
    components: {'disk-usage': disk_usage, 'items-view': items_view},
    props: {
        base: {type: String, required: true},
        offline: {type: Boolean, default: false},
        // Changes each time the machine dials back in, so a read that failed while it was
        // away is read again
        connected_at: {type: Number, default: null},
        // (path) => the address of a folder or a file in the host's Files, where it has one
        files_at: {type: Function, default: null},
    },
    // folder: a folder or a file was clicked to be seen in Files, its path
    emits: ['folder'],
    data: function () {
        // usage_device: the disk whose folders are counted, on its page; null for none.
        // usage_opened: the folders open in that tree, which a way to Files and Back finds open
        return {show_all: false, usage_device: null, usage_opened: []};
    },
    methods: {
        // The disks together, as the card on the Remotes page counts them
        summary_of: function (items) {
            const disks = items.filter(v => v.disk);
            if (disks.length === 0) {
                return '';
            }
            let used = 0;
            let total = 0;
            for (const item of disks) {
                used += item.used;
                total += item.total;
            }
            return `${disks.length} ${plural(disks.length, 'disk', 'disks')} · ${format_bytes(used)} of ${format_bytes(total)} used`;
        },
        // The disk a machine is about: the one mounted at /, else the fullest
        main_disk: function (items) {
            const disks = items.filter(v => v.disk);
            return disks.find(v => v.mounts.includes('/')) || disks.slice().sort((a, b) => b.used - a.used)[0];
        },
        // Its page, with the count of its folders in it
        usage_open: function (item) {
            if (this.usage_device !== item.device) {
                this.usage_close();
            }
            this.usage_device = item.device;
            this.$refs.list.item_open(item);
        },
        usage_close: function () {
            this.usage_device = null;
            this.usage_opened = [];
        },
        // Every tmpfs is called tmpfs: where it is mounted says which
        name_said: function (item) {
            return item.device.startsWith('/dev/') ? item.device : `${item.device} at ${item.mounts[0]}`;
        },
        // sda1 of /dev/sda1 and vg-root of /dev/mapper/vg-root; run-lock of a tmpfs at /run/lock
        step_of: function (item) {
            return item.device.startsWith('/dev/') ? item.device.split('/').pop() : item.mounts[0].split('/').filter(v => (v !== '')).join('-');
        },
        // The other places a device is mounted at, the first three, as its row says them
        also_text: function (mounts) {
            return `${mounts.slice(1, 4).join(', ')}${(mounts.length > 4) ? ` and ${mounts.length - 4} more` : ''}`;
        },
    },
};

function plural(count, one, many)
{
    return (count === 1) ? one : many;
}

export default disks;
