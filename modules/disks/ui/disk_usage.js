import clock_of from '../../clock_of.js';
import format_bytes from '../../format_bytes.js';

// What takes the space on one disk of a machine: its biggest folders, each with a bar of its
// share of what the disk uses, and a click on one opens the folders inside it. Counting reads
// every folder, a minute on a big disk, so a disk is counted once, when asked: the machine
// keeps what it found in every folder, and a folder opened is answered from that count at
// once, the count kept from before too, which says when it was made, until Refresh. While
// it is counted, the folders done so far show at once, already to be opened, with a clock and
// the folders still to come. What the agent could not read is in the tree too: a
// folder it could not read says so, docker's and the journal's own folders take the size they
// say they keep, files deleted but still open are a row of their own, and so is what is still
// in no folder. The space has to add up to what the disk uses, or the tree does not say where
// it went; and what the tree says of a row is what was counted or said, never a guess.
//
// What fills a disk is often one file, so the biggest files of a folder are rows among its
// folders, by name, read as the folder is opened: one deleted since the count is said to be gone.
// A row leads to where it is in Files, a file to its folder with the file ticked.
//
//     disk      {mounts, used, total}, the row of the disk list
//     files_at  (path) => the address of a folder or a file in the host's Files; none where the
//               host has no Files, and no row leads anywhere
//     opened    the folders open in the tree at first, by path
//
// Emits
//     folder    a row was clicked to be seen in Files: its path
//     opened    the folders open now, for the host to keep: the tree is made anew after a way
//               to Files and Back
//     again     the disk was counted again, and what it uses is to be read again with it
//     close
const PROGRESS_EVERY_MS = 1000;
// What is in no folder is worth a row of its own above this much of the disk
const UNSEEN_SHARE = 0.01;
const UNSEEN_LEAST = 256*1024**2;

const disk_usage = {
    template: `
<section class="disk-usage">
    <div class="list-tools">
        <h2>What takes the space on <code>{{ root }}</code></h2>
        <span class="muted">{{ format_bytes(disk.used) }} used of {{ format_bytes(disk.total) }}</span>
        <div class="list-right">
            <button type="button" :disabled="counting" @click="count_again"><span v-if="counting" class="spin"/>{{ counting ? 'Counting…' : 'Refresh' }}</button>
            <button type="button" @click="$emit('close')">Close</button>
        </div>
    </div>
    <p v-if="(top === undefined)" class="muted"><span class="spin"/>Counting every folder on this disk…</p>
    <div v-else-if="(top.state === 'counting')" class="du-live">
        <p class="du-live-line">
            <span><span class="spin"/>Counting every folder on this disk, which can take a minute on a big one</span>
            <span class="du-clock">{{ clock_text(now - top.started) }}</span>
        </p>
        <template v-if="(top_progress !== null)">
            <span class="meter du-live-bar"><i :style="{width: (share_of(top_so_far)*100).toFixed(1) + '%'}"></i></span>
            <p class="muted du-live-line">{{ format_bytes(top_so_far) }} of {{ format_bytes(disk.used) }} found so far · {{ top_progress.folders.length }} {{ (top_progress.folders.length === 1) ? 'folder' : 'folders' }} counted, {{ top_progress.waiting }} to go</p>
        </template>
    </div>
    <p v-else-if="(top.state === 'failed')" class="bad">{{ top.error }}</p>
    <ul v-if="(top !== undefined && top.state === 'done')" class="du-notes">
        <li v-for="line of notes" :key="line.text" :class="line.tone">{{ line.text }}</li>
    </ul>
    <div v-if="(top !== undefined && top.state !== 'failed')" class="du-tree" :class="{led: (files_at !== null)}" role="tree">
        <div v-for="row of rows" :key="row.key" class="du-line" role="none">
            <button type="button" class="du-row" :class="{dim: ((row.folder === false) && (row.said === false) && (row.file === false)), unseen: row.unseen, waiting: row.waiting}" :style="{'--depth': row.depth}" :disabled="((row.folder === false) && (row.at === ''))" role="treeitem" :aria-expanded="(row.folder ? row.open : undefined)" :title="row.tip" @click="row_click(row)">
                <span class="du-name">
                    <span class="du-fold" :class="{open: row.open}" aria-hidden="true"><svg v-if="row.folder" viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 6l6 6-6 6"/></svg></span>
                    <span class="du-words">
                        <code v-if="row.code">{{ row.name }}</code>
                        <span v-else><span v-if="row.busy" class="spin"/>{{ row.name }}</span>
                        <span v-if="(row.note !== '')" class="muted">{{ row.note }}</span>
                    </span>
                </span>
                <span class="du-bar meter" :class="{filling: row.waiting, none: ((row.size === null) && (row.waiting === false))}"><i :style="{width: (row.share*100).toFixed(1) + '%'}"></i></span>
                <span class="du-size">{{ (row.size === null) ? '' : format_bytes(row.size) }}</span>
            </button>
            <a v-if="(row.at !== '')" class="du-to" :href="row.at" :title="(row.file ? 'Show it in Files' : 'Open it in Files')" :aria-label="(row.file ? ('Show ' + row.name + ' in Files') : ('Open ' + row.name + ' in Files'))" @click.exact.prevent="$emit('folder', row.path)"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M3 7a1 1 0 0 1 1-1h5l2 2h9a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z"/></svg></a>
        </div>
    </div>
</section>
`,
    props: {
        base: {type: String, required: true},
        disk: {type: Object, required: true},
        files_at: {type: Function, default: null},
        opened: {type: Array, default: () => []},
    },
    emits: ['again', 'close', 'folder', 'opened'],
    data: function () {
        // counted: by folder, {state: counting | done | failed, started, at, answer, error},
        // at when the machine counted it, which a count it kept makes earlier than the answer
        // progress: by folder being counted, what the agent has counted of it so far
        // live: false once the machine's agent turns out to be from before progress
        return {counted: {}, open: {}, progress: {}, live: true, now: Date.now()};
    },
    computed: {
        root: function () {
            return this.disk.mounts[0];
        },
        top: function () {
            return this.counted[this.root];
        },
        top_progress: function () {
            return this.progress[this.root] || null;
        },
        top_so_far: function () {
            return (this.top_progress === null) ? 0 : this.top_progress.folders.reduce((sum, v) => sum + v.size, 0);
        },
        counting: function () {
            return Object.values(this.counted).some(v => v.state === 'counting');
        },
        // Every folder the agent could not read, in any count done so far
        unread: function () {
            const out = new Set();
            for (const here of Object.values(this.counted)) {
                for (const path of ((here.state === 'done') ? here.answer.unread : [])) {
                    out.add(path);
                }
            }
            return out;
        },
        // Every folder found so far that the agent's own user may not open, and so Files, which
        // works as that user, may not either; an agent from before says those du could not read
        locked: function () {
            const found = new Set();
            for (const here of Object.values(this.counted).filter(v => (v.state === 'done'))) {
                for (const path of (here.answer.locked || here.answer.unread)) {
                    found.add(path);
                }
            }
            return Array.from(found);
        },
        // The folders whose size the count could not see but somebody else can say: docker's,
        // as docker counts it, and the journal's, as journald does, where the agent's user could
        // not read them; and docker's layers on btrfs, each a subvolume du -x does not go into
        // (its volumes are plain folders, counted). [{path, size, who, here}], here the word on
        // the folder itself.
        known: function () {
            if ((this.top === undefined) || (this.top.state !== 'done')) {
                return [];
            }
            const answer = this.top.answer;
            const extras = answer.extras || {};
            const said = [];
            if ((typeof extras.docker_root === 'string') && Array.isArray(extras.docker)) {
                if ((answer.rooted !== true) && this.unreadable(extras.docker_root)) {
                    const size = extras.docker.reduce((sum, v) => sum + v.size, 0);
                    said.push({path: extras.docker_root, size, who: 'docker', here: `could not be read: docker says it keeps ${format_bytes(size)} here`});
                }
                else if (extras.docker_driver === 'btrfs') {
                    const size = extras.docker.filter(v => v.what !== 'local volumes').reduce((sum, v) => sum + v.size, 0);
                    said.push({path: extras.docker_root, size, who: 'docker', here: `with ${format_bytes(size)} docker says it keeps here in btrfs subvolumes, which the count does not go into`});
                }
            }
            if ((extras.journal > 0) && (answer.rooted !== true) && this.unreadable('/var/log/journal')) {
                said.push({path: '/var/log/journal', size: extras.journal, who: 'the journal', here: `could not be read: the journal says it keeps ${format_bytes(extras.journal)} here`});
            }
            return said.filter(v => (v.size > 0) && this.inside(v.path, this.root));
        },
        // Files deleted while a program still holds them open, on this disk, as the agent found
        // them; null where it did not look (an agent from before) or found none
        deleted: function () {
            if ((this.top === undefined) || (this.top.state !== 'done')) {
                return null;
            }
            const deleted = this.top.answer.deleted;
            return ((deleted === undefined) || (deleted === null) || (deleted.size === 0)) ? null : deleted;
        },
        // What the disk uses that no folder holds, as far as the count and what was said go
        unseen: function () {
            if ((this.top === undefined) || (this.top.state !== 'done')) {
                return 0;
            }
            const missing = this.disk.used - this.top.answer.total - this.known.reduce((sum, v) => sum + v.size, 0) - ((this.deleted === null) ? 0 : this.deleted.size);
            return (missing > Math.max(UNSEEN_LEAST, this.disk.used*UNSEEN_SHARE)) ? missing : 0;
        },
        // A bar is a share of what the disk uses, so the bars of the tree add up to it
        scale: function () {
            const counted = ((this.top !== undefined) && (this.top.state === 'done')) ? this.top.answer.total : 0;
            return Math.max(1, this.disk.used, counted);
        },
        notes: function () {
            const answer = this.top.answer;
            const out = [];
            if ((answer.rooted !== true) && (answer.unread.length > 0)) {
                const parts = unread_grouped(answer.unread);
                const named = parts.slice(0, 4).join(', ');
                const more = (parts.length > 4) ? `, and ${parts.length - 4} more` : '';
                const what = (this.known.length > 0) ? `: in the tree with what ${this.known.map(v => v.who).join(' and ')} ${(this.known.length === 1) ? 'says it keeps' : 'say they keep'}, the rest under "In no folder counted"` : `: what they hold is under "In no folder counted"`;
                out.push({tone: 'bad', text: `The agent, as its own user, could not read ${answer.unread.length} ${(answer.unread.length === 1) ? 'folder' : 'folders'} (${named}${more})${what}. On a machine with the agent's root half, every folder is counted.`});
            }
            const extras = answer.extras || {};
            if (Array.isArray(extras.docker) && (extras.docker.length > 0)) {
                const where = (typeof extras.docker_root === 'string') ? `, in ${extras.docker_root}` : '';
                out.push({tone: '', text: `Docker says it keeps ${extras.docker.map(v => `${format_bytes(v.size)} in ${v.what}`).join(', ')}${where}.`});
            }
            if (extras.journal > 0) {
                out.push({tone: '', text: `The system journal takes ${format_bytes(extras.journal)}.`});
            }
            const parts = (answer.parts || []).map(v => v.path);
            if (parts.length > 0) {
                const one = (parts.length === 1);
                out.push({tone: '', text: `${parts.join(', ')} ${one ? 'is' : 'are'} this disk too, mounted on ${one ? 'its' : 'their'} own: counted with it.`});
            }
            const elsewhere = this.disk.mounts.filter(v => (this.inside(v, this.root) === false));
            if (elsewhere.length > 0) {
                out.push({tone: '', text: `This disk is also mounted at ${elsewhere.join(', ')}, outside ${this.root}: not counted here.`});
            }
            out.push({tone: 'muted', text: `Counted ${(answer.rooted === true) ? 'as root' : 'as the agent\'s user'} in ${(answer.took_ms/1000).toFixed(1)}s ${this.at_text(this.top.at)}, this disk alone.`});
            return out;
        },
        // The tree as rows: a folder's own folders under it while it is open, biggest first, the
        // files lying in it among them (rows_of_files); a folder being counted shows the folders
        // done so far and one row for the rest, with its clock
        rows: function () {
            const out = [];
            const self = this;
            function walk(path, depth) {
                const here = self.counted[path];
                if ((here === undefined) || (here.state === 'failed')) {
                    out.push(Object.assign(row_said(path, depth, (here === undefined) ? 'counting…' : here.error), {busy: (here === undefined)}));
                    return;
                }
                if ((here.state === 'done') && (here.answer.gone === true)) {
                    out.push(Object.assign(row_said(path, depth, 'gone since the count'), {key: `${path}#gone`}));
                    return;
                }
                const folders = (here.state === 'done') ? here.answer.folders : (self.progress[path] || {folders: []}).folders;
                const list = folders.map(v => self.row_of(v, depth));
                if (here.state === 'done') {
                    list.push(...self.rows_of_files(path, depth, here.answer));
                }
                if ((path === self.root) && (self.deleted !== null)) {
                    list.push(Object.assign(row_said(path, depth, 'Deleted files, still open'), {key: `${path}#deleted`, code: false, unseen: true, said: true, note: self.deleted_note(here.answer), size: self.deleted.size, share: self.deleted.size/self.scale}));
                }
                if ((path === self.root) && (self.unseen > 0)) {
                    list.push(Object.assign(row_said(path, depth, 'In no folder counted'), {key: `${path}#unseen`, code: false, unseen: true, said: true, note: self.unseen_note(here.answer), size: self.unseen, share: self.unseen/self.scale}));
                }
                list.sort((a, b) => b.size - a.size);
                for (const row of list) {
                    out.push(row);
                    if (row.open) {
                        walk(row.path, depth + 1);
                    }
                }
                if (here.state === 'counting') {
                    out.push(self.row_waiting(path, depth));
                }
            }
            walk(this.root, 0);
            return out;
        },
    },
    watch: {
        root: {
            immediate: true,
            handler: function () {
                this.open = Object.fromEntries(this.opened.map(v => [v, true]));
                this.count_all(false);
            },
        },
    },
    unmounted: function () {
        this.ticking_stop();
    },
    methods: {
        format_bytes: function (bytes) {
            return format_bytes(bytes);
        },
        // "2m 05s", the short way a clock says it
        clock_text: function (ms) {
            const total = Math.max(0, Math.round(ms/1000));
            return (total < 60) ? `${total}s` : `${Math.floor(total/60)}m ${String(total % 60).padStart(2, '0')}s`;
        },
        // "at 13:41:20", as the disk list says when it was read; a count from another day names
        // the day too: "on 25 Dec 13:41:20"
        at_text: function (at) {
            const is_today = (new Date(at).toDateString() === new Date().toDateString());
            return `${is_today ? 'at' : 'on'} ${clock_of(at, Date.now(), {seconds: true})}`;
        },
        share_of: function (bytes) {
            return Math.min(1, bytes/this.scale);
        },
        inside: function (path, folder) {
            return (path === folder) || path.startsWith((folder === '/') ? '/' : `${folder}/`);
        },
        unreadable: function (path) {
            return Array.from(this.unread).some(v => this.inside(path, v));
        },
        // One folder of a count: its size with what was said of the folders in it it could not
        // read, and a word on where that came from
        row_of: function (folder, depth) {
            const known = this.known.filter(v => this.inside(v.path, folder.path));
            const extra = known.reduce((sum, v) => sum + v.size, 0);
            const unread = this.unread.has(folder.path);
            const exact = known.find(v => v.path === folder.path);
            let note = '';
            if (exact !== undefined) {
                note = exact.here;
            }
            else if (extra > 0) {
                note = `with ${format_bytes(extra)} that ${known.map(v => v.who).join(' and ')} ${(known.length === 1) ? 'keeps' : 'keep'} in it`;
            }
            else if (unread) {
                note = 'could not be read';
            }
            const size = folder.size + extra;
            const open = (this.open[folder.path] === true);
            return {key: folder.path, path: folder.path, tip: this.tip_of(folder.path), name: folder.path.split('/').pop(), code: true, note, depth, size, share: size/this.scale, folder: (unread === false), file: false, at: this.at_of(folder.path), open, unseen: false, waiting: false, said: (extra > 0)};
        },
        // The files lying in a folder, as rows: the biggest by name, the smaller ones as one, and
        // the room of those that are there no more. One row for them all where nobody can name
        // them: an agent from before, or a folder only root may open on a machine with no root half.
        rows_of_files: function (path, depth, answer) {
            if (Array.isArray(answer.files_named) === false) {
                return (answer.files > 0) ? [this.row_of_words(path, depth, 'files', 'files here', answer.files)] : [];
            }
            const out = answer.files_named.map(v => this.row_of_file(path, depth, v));
            const rest = answer.files_rest;
            if (rest.count > 0) {
                const what = plural(rest.count, 'file', 'files');
                out.push(this.row_of_words(path, depth, 'files', `${rest.count.toLocaleString('en-US')} ${(out.length > 0) ? `smaller ${what}` : `${what} here`}`, rest.size));
            }
            if (answer.files_gone > 0) {
                out.push(Object.assign(this.row_of_words(path, depth, 'gone', 'gone since the count', answer.files_gone), {share: 0}));
            }
            if ((out.length === 0) && (answer.folders.length === 0)) {
                out.push(Object.assign(row_said(path, depth, 'nothing in it'), {key: `${path}#files`}));
            }
            return out;
        },
        row_of_words: function (path, depth, key, words, size) {
            return Object.assign(row_said(path, depth, words), {key: `${path}#${key}`, size, share: size/this.scale});
        },
        row_of_file: function (folder, depth, file) {
            const path = (folder === '/') ? `/${file.name}` : `${folder}/${file.name}`;
            const note = (file.links > 1) ? `one of ${file.links} names of the same file` : '';
            return Object.assign(row_said(path, depth, file.name), {key: path, tip: this.tip_of(path), code: true, note, size: file.size, share: file.size/this.scale, file: true, at: this.at_of(path)});
        },
        // Where Files shows a folder or a file; '' where it cannot
        at_of: function (path) {
            return ((this.files_at === null) || this.is_locked(path)) ? '' : this.files_at(path);
        },
        is_locked: function (path) {
            return this.locked.some(v => this.inside(path, v));
        },
        tip_of: function (path) {
            return ((this.files_at !== null) && this.is_locked(path)) ? `${path}, which only root may open: Files cannot` : path;
        },
        // "held by java (pid 812), nginx (pid 90)"; as a user, only the user's own programs show
        deleted_note: function (answer) {
            const by = this.deleted.programs.map(v => `${v.name} (pid ${v.pid})`).join(', ');
            return `held by ${by}${(answer.rooted === true) ? '' : ', as far as the agent\'s user can see'}`;
        },
        // Only what is known: the folders the agent could not read, and on btrfs, where du -x
        // does not go. Why the rest is in no folder, the count cannot tell.
        unseen_note: function (answer) {
            const unread = (answer.rooted !== true) ? answer.unread.length : 0;
            const said = (unread > 0) ? [`with what the ${unread} ${(unread === 1) ? 'folder' : 'folders'} the agent could not read hold`] : ['no folder the count reached holds it'];
            if (answer.type === 'btrfs') {
                said.push('it does not go into btrfs subvolumes mounted nowhere, snapshots among them');
            }
            return said.join('; ');
        },
        // The row for what a count has yet to say: how long it has gone, and what comes next;
        // its line is cut before the bar, and its tooltip names every folder the agent said
        row_waiting: function (path, depth) {
            const progress = this.progress[path];
            const started = this.counted[path].started;
            let note = this.clock_text(this.now - started);
            let tip = path;
            if ((progress !== undefined) && (progress.waiting > 0)) {
                const names = progress.waiting_shown.map(v => v.split('/').pop());
                const rest = progress.waiting - names.length;
                note = `${note} · ${progress.waiting} to go: ${names.slice(0, 5).join(', ')}${(progress.waiting > 5) ? '…' : ''}`;
                tip = `${progress.waiting} to go in ${path}: ${names.join(', ')}${(rest > 0) ? `, and ${rest} more` : ''}`;
            }
            return Object.assign(row_said(path, depth, 'counting…'), {key: `${path}#counting`, code: false, note, tip, waiting: true, busy: true});
        },
        // A folder opens and closes; a file is shown in Files
        row_click: function (row) {
            if (row.folder === false) {
                if (row.at !== '') {
                    this.$emit('folder', row.path);
                }
                return;
            }
            this.open[row.path] = (row.open === false);
            this.$emit('opened', this.open_now());
            if ((row.open === false) && (this.counted[row.path] === undefined)) {
                this.count(row.path, false, false);
            }
        },
        open_now: function () {
            return Object.keys(this.open).filter(v => this.open[v]);
        },
        // A new count of the disk. What the disk uses is read again with it, or the room of a
        // file deleted since would be said to be in no folder.
        count_again: async function () {
            await this.count_all(true);
            this.$emit('again');
        },
        // The disk counted, and the folders open in the tree. They show what is counted in them
        // as it goes, and are asked once it is done: asked before, they would be answered from the
        // count it replaces, or each counted on its own.
        count_all: async function (again) {
            const open = this.open_now();
            this.counted = {};
            this.progress = {};
            for (const path of open) {
                this.counted[path] = {state: 'counting', started: Date.now(), at: null, answer: null, error: null};
            }
            await this.count(this.root, (this.root === '/'), again);
            for (const path of open) {
                this.count(path, false, false);
            }
        },
        // again: a new count, where a count the machine keeps would do otherwise
        count: async function (path, extras, again) {
            const before = this.counted[path];
            const started = ((before !== undefined) && (before.state === 'counting')) ? before.started : Date.now();
            this.counted[path] = {state: 'counting', started, at: null, answer: null, error: null};
            this.ticking_start();
            try {
                const answer = await fetch(`${this.base}/usage?path=${encodeURIComponent(path)}${extras ? '&extras=1' : ''}${again ? '&again=1' : ''}`);
                const said = await answer.json();
                if (answer.ok === false) {
                    throw new Error(said.error || `the machine answered ${answer.status}`);
                }
                // An agent from before kept counts says no age: it has just counted
                this.counted[path] = {state: 'done', started, at: Date.now() - (said.age_ms || 0), answer: said, error: null};
            }
            catch (error) {
                this.counted[path] = {state: 'failed', started, at: null, answer: null, error: error.message};
            }
            finally {
                delete this.progress[path];
            }
        },
        // Every second while something is counted: the clock moves, and each count says how far
        // it has got. An agent from before progress says so once, and the clock goes on alone.
        ticking_start: function () {
            if (this.ticking !== undefined) {
                return;
            }
            const self = this;
            this.ticking = setInterval(function () {
                self.now = Date.now();
                if (self.counting === false) {
                    self.ticking_stop();
                    return;
                }
                self.progress_read();
            }, PROGRESS_EVERY_MS);
        },
        ticking_stop: function () {
            if (this.ticking !== undefined) {
                clearInterval(this.ticking);
                this.ticking = undefined;
            }
        },
        progress_read: async function () {
            if ((this.live === false) || (this.asking === true)) {
                return;
            }
            this.asking = true;
            try {
                for (const path of Object.keys(this.counted).filter(v => this.counted[v].state === 'counting')) {
                    const answer = await fetch(`${this.base}/usage/progress?path=${encodeURIComponent(path)}`);
                    if (answer.ok === false) {
                        this.live = (answer.status !== 400) && (answer.status !== 404);
                        return;
                    }
                    const said = await answer.json();
                    if ((said.counting === true) && (this.counted[path] !== undefined) && (this.counted[path].state === 'counting')) {
                        this.progress[path] = said;
                    }
                }
            }
            catch {
                // The machine did not answer this time: the next tick asks again
            }
            finally {
                this.asking = false;
            }
        },
    },
};

// A row that is no folder: a word in place of a name, at the place of the folder it is about;
// busy where the word is work going on (counting…), which turns a ring in front of it
function row_said(path, depth, name)
{
    return {key: `${path}#said`, path, tip: path, name, code: false, note: '', depth, size: null, share: 0, folder: false, file: false, at: '', open: false, unseen: false, waiting: false, said: false, busy: false};
}

function plural(count, one, many)
{
    return (count === 1) ? one : many;
}

// Many unreadable folders side by side say little one by one: "58 in /tmp" says it whole
function unread_grouped(paths)
{
    const by_parent = new Map();
    for (const path of paths) {
        const parent = path.slice(0, path.lastIndexOf('/')) || '/';
        by_parent.set(parent, (by_parent.get(parent) || []).concat([path]));
    }
    const out = [];
    for (const [parent, list] of by_parent) {
        if (list.length >= 3) {
            out.push(`${list.length} in ${parent}`);
        }
        else {
            out.push(...list);
        }
    }
    return out;
}

export default disk_usage;
