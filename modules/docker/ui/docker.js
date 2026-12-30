import docker_users from './docker_users.js';
import file_manager from 'file_manager/file_manager.js';
import items_view from '../../items_view.js';
import page_under from '../../page_under.js';
import terminal from 'terminal/terminal.js';
import under_page from '../../under_page.js';
import unread_note from '../../unread_note.js';

// Every container of one machine, each compose project together: what runs, from which
// image, on which ports, since when — and the few things done to it most often. A project is
// updated the way it is by hand in its folder, its output shown as it comes. A click on a
// container, an image, a volume or a network goes to its own page; a container's files, in the
// File Manager, and a shell in it, in the Terminal, are pages under its own, each at its own
// address, and so are a long action (run) and what Free space asks (free/<project>). The host
// page gives the API, the colours and its usual classes: card, list-head, dot,
// link, muted, bad; its lists are the page's items-view, drawn as the manifest's columns say,
// imported from the page beside it.
const docker = {
    template: `
<article class="dk">
    <!-- A container or a volume, opened: its files through the File Manager, a shell through the
         Terminal, each a page under its own -->
    <under-page v-if="(open !== null)" :key="open.at.join('/')" :at="open.at" :name="VIEWS[open.what]" :title="(VIEWS[open.what] + ' of ' + open.title)" :says="open.subtitle">
        <template #acts>
            <span v-if="(open.views.length > 1)" class="seg"><button v-for="what of open.views" :key="what" type="button" :class="{on: (what === open.what)}" @click="view_open(what)">{{ VIEWS[what] }}</button></span>
        </template>
        <file-manager v-if="(open.what === 'files')" :key="('files-' + open.key)" class="dk-view" :base="open.files" :start="open.start" :theme="theme" :offline="offline" :title="open.title" :home_title="open.home_title"/>
        <terminal v-else :key="('shell-' + open.key)" class="dk-view dk-terminal" :url="open.shell" :theme="theme" :restart="true">
            <template #head><span/></template>
        </terminal>
    </under-page>
    <!-- Containers, images, volumes and networks, one at a time, each with its count, joined
         as one switch; what is going on or how many run; Prune and Refresh.
         Under them on Containers, what docker holds on the disk in all, its parts in the
         colours of every bar in the table -->
    <div class="card dk-top">
        <div class="dk-tabs">
            <span class="dt-chips">
                <button v-for="item of TABS" :key="item.value" type="button" class="chip" :class="{on: (tab === item.value)}" @click="tab_open(item.value)">{{ item.label }} <span class="muted">{{ count_of(item.value) }}</span></button>
            </span>
            <button v-if="(run !== null)" type="button" class="chip dk-run-chip" :class="{bad: (run.phase === 'failed')}" title="Its steps and what it printed" @click="run_open"><span v-if="(run.phase === 'running')" class="spin"/>{{ run.title }}: {{ (run.phase === 'running' ? 'running' : run.phase) }}</button>
            <span v-if="((note !== '') && (listed !== null))" :class="(bad ? 'bad' : 'muted')"><span v-if="(bad === false)" class="spin"/>{{ note }}</span>
            <span v-else-if="(tab === 'containers' && containers !== null)" class="muted">{{ summary }}</span>
            <div class="list-acts">
                <template v-if="(pruning !== '')">
                    <span class="bad">{{ PRUNE_ASKS[pruning] }}</span>
                    <button type="button" class="danger" @click="prune(pruning)">Remove</button>
                    <button type="button" @click="pruning = ''">Cancel</button>
                </template>
                <template v-else>
                    <button v-if="(tab === 'images')" type="button" :disabled="(busy || running_now || offline)" title="Images with no name left, which a newer pull replaced" @click="pruning = 'images'">Prune dangling…</button>
                    <button v-if="(tab === 'images')" type="button" :disabled="(busy || running_now || offline)" title="Every image no container was made from" @click="pruning = 'images-all'">Prune unused…</button>
                    <button v-if="(tab === 'volumes')" type="button" :disabled="(busy || running_now || offline)" title="Every volume no container mounts, and what is in it" @click="pruning = 'volumes'">Prune unused…</button>
                    <button v-if="(tab === 'networks')" type="button" :disabled="(busy || running_now || offline)" title="Every network no container is on" @click="pruning = 'networks'">Prune unused…</button>
                    <button type="button" class="icon-button" title="Refresh" aria-label="Refresh" :disabled="(busy || running_now || offline)" @click="tab_read"><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3"/><path d="M19.5 2.5v4.2h-4.2"/></svg></button>
                </template>
            </div>
        </div>
        <div v-if="((tab === 'containers') && (containers !== null) && ((disk !== null) || disk_reading || (disk_error !== '')))" class="dk-disk-sum">
            <div class="dk-disk-line">
                <span class="dk-disk-head"><span v-if="disk_reading" class="spin"/>{{ disk_head }}</span>
                <button v-if="((disk !== null) && (disk.totals.images_unused > 0))" type="button" class="link" title="The Images tab, where Prune unused takes them away; a project's own old images go with its Free space" @click="tab_open('images')">{{ format_bytes(disk.totals.images_unused) }} of images no container uses</button>
                <span v-if="(disk_missing !== '')" class="muted">{{ disk_missing }}</span>
                <span v-if="(disk_error !== '')" class="bad">the disk was not counted: {{ disk_error }}</span>
            </div>
            <span v-if="(disk !== null)" class="dk-bar dk-bar-wide" aria-hidden="true"><i v-for="part of disk_segments(disk_totals, disk_all)" :key="part.key" :class="('dk-' + part.key)" :style="{width: (part.share + '%')}"/></span>
            <div v-if="(disk !== null)" class="dk-disk-keys">
                <span v-for="part of disk_totals" :key="part.key" class="dk-key"><i :class="('dk-' + part.key)"/>{{ part.label }} <b>{{ format_bytes(part.size) }}</b></span>
            </div>
        </div>
    </div>
    <!-- The tab's list, till it is there -->
    <unread-note v-if="(listed === null)" card :trouble="(bad ? ('The ' + tab + ' could not be read: ' + note) : '')" :under="[tab]" @again="tab_read"/>
    <!-- Containers as a tree: each compose project a branch that folds, its row its name, the
         disk it takes (a click says of what) and Update or Down and up for the whole
         project; a container of none a root. A row's buttons show where the pointer or the
         focus is, and always on a touch screen. A status is the kit's pill -->
    <items-view v-if="(tab === 'containers')" v-show="(containers !== null)" class="dk-table dk-quiet" :items="container_rows" :known="(containers !== null)" module="docker" kind="containers" :under="['containers']" :name_of="(item => item.name)" :says_of="(item => ({text: (item.image + ((item.project === null) ? '' : (' · in the project ' + item.project))), tone: ''}))" :step="(item => item.name)" state="status" :said="note" :said_bad="bad" :columns_added="DISK_COLUMNS" :group_cells="['disk', 'actions']" actions_label="Change" empty="No containers on this machine, running or not.">
        <template #group_head="{group}">
            <div class="dk-group-head">
                <b :title="(group_of(group).dir || '')">{{ group_of(group).title }}</b>
                <span v-if="(group_of(group).up < group_of(group).containers.length)" class="dk-down">{{ group_of(group).counts }}</span>
            </div>
            <!-- What the project's disk is made of, opened from its size -->
            <div v-if="((parts_open[group] === true) && (disk_of(group) !== null))" class="dk-parts">
                <template v-for="part of parts_of(group)" :key="part.key">
                    <span class="dk-part-name"><i :class="('dk-' + part.key)"/>{{ part.label }}</span>
                    <span><b>{{ (part.size === null ? 'not counted' : format_bytes(part.size)) }}</b> <span class="muted">{{ part.said }}</span></span>
                </template>
            </div>
        </template>
        <template #group-disk="{group}">
            <button v-if="(disk_of(group) !== null)" type="button" class="dk-size" :aria-expanded="(parts_open[group] === true)" :title="parts_title(group)" @click="parts_toggle(group)">
                <span class="dk-bar" aria-hidden="true"><i v-for="part of disk_segments(parts_of(group), disk_max)" :key="part.key" :class="('dk-' + part.key)" :style="{width: (part.share + '%')}"/></span>
                <b>{{ format_bytes(disk_of(group).total) }}</b>
            </button>
            <span v-else-if="disk_reading" class="spin" aria-label="counting"/>
        </template>
        <template #group_actions="{group, ask}">
            <template v-if="(group_of(group).dir !== null)">
                <button type="button" :disabled="(acting !== '' || running_now || offline)" title="docker compose pull, then up -d: only what changed is made again" @click="project_act(group, 'update')">Update</button>
                <button type="button" :disabled="(acting !== '' || running_now || offline)" title="docker compose pull, down, up -d: every container is made again" @click="ask('Every container down and up?', 'Down and up', () => project_act(group, 'recreate'))">Down and up…</button>
                <button type="button" :disabled="(acting !== '' || running_now || offline)" title="down, its old images removed, up -d: what it no longer needs, taken off the disk" @click="click_free_space(group)">Free space…</button>
            </template>
        </template>
        <template #cell-name="{item, more}">
            <template v-if="more">{{ item.name }}</template>
            <template v-else>
                <b :title="item.name">{{ (item.service === null ? item.name : item.service) }}</b>
                <span v-if="((item.service !== null) && (name_default(item) === false))" class="muted dk-cut" :title="item.name">{{ item.name }}</span>
            </template>
        </template>
        <template #cell-image="{item, more}">
            <code v-if="more">{{ item.image }}</code>
            <span v-else class="muted dk-cut" :title="item.image">{{ image_short(item.image) }}</span>
        </template>
        <template #cell-ports="{item, more}"><span :class="{muted: (more === false)}">{{ item.ports.join(', ') }}</span></template>
        <template #cell-status="{item}"><span class="st-pill" :class="tone_of(item)"><i aria-hidden="true"/><span>{{ item.status }}</span></span></template>
        <template #cell-disk="{item, more}">
            <template v-if="(more && (item.disk.size !== null))">{{ item.disk.said }}</template>
            <span v-else-if="(item.disk.size !== null)" class="muted" :title="item.disk.said">{{ format_bytes(item.disk.size) }}</span>
            <span v-else-if="disk_reading" class="spin" aria-label="counting"/>
            <span v-else/>
        </template>
        <template #details="{item}">
            <div v-if="(item.project !== null)"><dt>Compose project</dt><dd>{{ item.project }} <span v-if="(item.service !== null)" class="muted">its service {{ item.service }}</span></dd></div>
            <div v-if="(item.dir !== null)"><dt>Its folder</dt><dd><code>{{ item.dir }}</code></dd></div>
            <div v-if="(used_from('volumes', item).length > 0)"><dt>Volumes</dt><dd class="dk-links"><button v-for="volume of used_from('volumes', item)" :key="volume.name" type="button" class="link" @click="thing_open('volumes', volume)">{{ volume_label(volume.name) }}</button></dd></div>
            <div v-if="(used_from('networks', item).length > 0)"><dt>Networks</dt><dd class="dk-links"><button v-for="network of used_from('networks', item)" :key="network.id" type="button" class="link" @click="thing_open('networks', network)">{{ network.name }}</button></dd></div>
            <div><dt>Created</dt><dd :title="new Date(item.created_ms).toLocaleString('en-GB', {dateStyle: 'long', timeStyle: 'medium'})">{{ ago(item.created_ms) }}</dd></div>
            <div><dt>Id</dt><dd><code>{{ short_id(item.id) }}</code></dd></div>
        </template>
        <template #actions="{item, ask}">
            <template v-if="(item.state === 'running')">
                <button v-if="files_able" type="button" :disabled="running_now" @click="container_open(item, 'files')">Files</button>
                <button v-if="shell_able" type="button" :disabled="running_now" @click="container_open(item, 'shell')">Shell</button>
            </template>
            <span v-if="item.own" class="muted" title="Started and stopped by its service">run by its service</span>
            <template v-else-if="(item.state !== 'running')">
                <button type="button" :disabled="(acting !== '' || running_now || offline)" @click="container_act(item, 'start')">Start</button>
                <button type="button" class="danger" :disabled="(acting !== '' || running_now || offline)" title="Take the container away; its image and volumes stay" @click="ask('Remove it?', 'Remove', () => container_act(item, 'remove'))">Remove…</button>
            </template>
            <template v-else>
                <button type="button" :disabled="(acting !== '' || running_now || offline)" @click="container_act(item, 'restart')">Restart</button>
                <button type="button" :disabled="(acting !== '' || running_now || offline)" @click="container_act(item, 'stop')">Stop</button>
            </template>
        </template>
    </items-view>
    <!-- Images: what each is called, how big, how old, which containers were made from it -->
    <items-view v-else-if="(tab === 'images')" v-show="(images !== null)" class="dk-table dk-quiet" :items="images_sorted" :known="(images !== null)" module="docker" kind="images" :under="['images']" :name_of="image_name" :says_of="(item => ({text: (format_bytes(item.size) + ' · ' + users_said(item.used_by, 'used by', 'no container was made from it')), tone: ''}))" :step="(item => short_id(item.id))" :said="note" :said_bad="bad" actions_label="Change" empty="No images on this machine.">
        <template #cell-tags="{item, more}">
            <template v-if="more">{{ image_name(item) }}</template>
            <b v-else class="dk-cut" :title="item.tags.join(', ')">{{ (item.tags.length === 0 ? image_name(item) : item.tags.join(', ')) }}</b>
        </template>
        <template #cell-id="{item, more}">
            <code v-if="more">{{ bare_id(item.id) }}</code>
            <span v-else class="muted">{{ short_id(item.id) }}</span>
        </template>
        <template #cell-used_by="{item, more}"><docker-users :names="item.used_by" :whole="more" @open="container_show"/><span v-if="item.read_only" class="muted"> · read-only</span></template>
        <template #details="{item}">
            <div v-if="(item.tags.length > 1)"><dt>Its other names</dt><dd>{{ item.tags.slice(1).join(', ') }}</dd></div>
        </template>
        <template #actions="{item, ask}">
            <button v-if="(item.tags.length > 0)" type="button" :disabled="(acting !== '' || running_now || offline)" :title="('docker pull ' + item.tags[0])" @click="pull(item)">Pull</button>
            <button type="button" class="danger" :disabled="(item.used_by.length > 0 || item.read_only || acting !== '' || running_now || offline)" :title="(item.read_only ? 'In a store this engine may only read' : (item.used_by.length > 0 ? 'A container was made from it' : 'Take it off the machine'))" @click="ask('Remove it?', 'Remove', () => remove('images', bare_id(item.id)))">Remove…</button>
        </template>
    </items-view>
    <!-- Volumes: whose they are, how big, and which containers mount them -->
    <items-view v-else-if="(tab === 'volumes')" v-show="(volumes !== null)" class="dk-table dk-quiet" :items="volumes_sorted" :known="(volumes !== null)" module="docker" kind="volumes" :under="['volumes']" :name_of="(item => volume_label(item.name))" :says_of="(item => ({text: users_said(item.used_by, 'mounted by', 'no container mounts it'), tone: ''}))" :said="note" :said_bad="bad" :columns_added="SIZE_COLUMNS" actions_label="Change" empty="No volumes on this machine.">
        <template #cell-name="{item, more}">
            <template v-if="more">{{ item.name }}</template>
            <b v-else class="dk-cut" :title="item.name">{{ volume_label(item.name) }}</b>
        </template>
        <template #cell-size="{item, more}">
            <span v-if="(typeof item.size === 'number')" :class="{muted: (more === false)}">{{ format_bytes(item.size) }}</span>
            <span v-else-if="(item.size === 'counting')" class="spin" aria-label="counting"/>
            <span v-else/>
        </template>
        <template #cell-project="{item, more}"><span :class="{'muted dk-cut': (more === false)}" :title="item.project">{{ item.project }}</span></template>
        <template #cell-used_by="{item, more}"><docker-users :names="item.used_by" :whole="more" @open="container_show"/></template>
        <template #details="{item}">
            <div v-if="(item.mounts.length > 0)"><dt>Where they see it</dt><dd><div v-for="mount of item.mounts" :key="(mount.id + mount.destination)"><code>{{ mount.destination }}</code> <span class="muted">in {{ mount.name }}</span></div></dd></div>
            <div v-if="(item.mountpoint !== null)" class="wide"><dt>Its files on the machine</dt><dd><code>{{ item.mountpoint }}</code></dd></div>
        </template>
        <template #actions="{item, ask}">
            <button v-if="(volume_way(item) !== null)" type="button" :disabled="(opening !== '' || running_now || offline)" :title="volume_way(item).subtitle" @click="volume_open(item, 'files')"><span v-if="(opening === item.name)" class="spin"/>{{ (opening === item.name ? 'opening…' : 'Files') }}</button>
            <button type="button" class="danger" :disabled="(item.used_by.length > 0 || acting !== '' || running_now || offline)" :title="(item.used_by.length > 0 ? 'A container mounts it' : 'Take it off the machine, with what is in it')" @click="ask('Remove it, and what is in it?', 'Remove', () => remove('volumes', item.name))">Remove…</button>
        </template>
    </items-view>
    <!-- Networks: whose they are, their addresses, and which containers are on them -->
    <items-view v-else v-show="(networks !== null)" class="dk-table dk-quiet" :items="networks_sorted" :known="(networks !== null)" module="docker" kind="networks" :under="['networks']" :name_of="(item => item.name)" :says_of="(item => ({text: ((item.subnet || 'no addresses of its own') + ' · ' + users_said(item.used_by, 'joined by', 'no container is on it')), tone: ''}))" :step="(item => item.name)" :said="note" :said_bad="bad" actions_label="Change" empty="No networks on this machine.">
        <template #cell-name="{item, more}">
            <template v-if="more">{{ item.name }}</template>
            <b v-else class="dk-cut" :title="item.name">{{ item.name }}</b>
        </template>
        <template #cell-project="{item, more}"><span :class="{'muted dk-cut': (more === false)}" :title="item.project">{{ item.project }}</span></template>
        <template #cell-subnet="{item, more}"><span :class="{'muted dk-cut': (more === false)}" :title="item.subnet">{{ item.subnet }}</span></template>
        <template #cell-used_by="{item, more}"><docker-users :names="item.used_by" none="none" :whole="more" @open="container_show"/></template>
        <template #details="{item}"><div><dt>Id</dt><dd><code>{{ short_id(item.id) }}</code></dd></div></template>
        <template #actions="{item, ask}">
            <span v-if="item.builtin" class="muted">built in</span>
            <button v-else type="button" class="danger" :disabled="(item.used_by.length > 0 || acting !== '' || running_now || offline)" :title="(item.used_by.length > 0 ? 'A container is on it' : 'Take it off the machine')" @click="ask('Remove it?', 'Remove', () => remove('networks', item.id))">Remove…</button>
        </template>
    </items-view>
    <!-- A long action, on a page of its own: that it runs and for how long, which step, how far,
         and every line it printed as it printed it, as a terminal shows them. It goes on when the
         page is left, the tab's head saying so and leading back -->
    <under-page v-if="((run !== null) || run_looked)" :at="RUN_AT" :name="run_title" :says="(run_said + (running_now ? ' · it goes on when this page is left' : ''))" :tone="(((run !== null) && (run.phase === 'failed')) ? 'bad' : '')" :lost="(run === null)" :trouble="run_none_said" @open="output_end">
        <template #state><span class="st-pill" :class="{running: 'busy', failed: 'bad'}[run.phase] || 'run'"><i aria-hidden="true"/><span>{{ run.phase }}</span></span></template>
        <template #acts><button type="button" @click="click_back_to_docker">Back to Docker</button></template>
        <div v-if="(running_now || (run.lines.length > 0) || (run.progress !== null))" class="card dk-run">
            <div v-if="((run.progress !== null) && (run.progress.total > 0))" class="dk-progress">
                <span class="meter"><i :style="{width: (Math.max(1, Math.round(run_ratio * 100)) + '%')}"/></span>
                <span class="muted">{{ run_progress_text }}</span>
            </div>
            <div ref="output" class="dk-output" role="log"><div v-for="(line, i) of run.lines" :key="i" :class="{'dk-command': line.startsWith('$ ')}">{{ line }}</div><span v-if="running_now" class="dk-caret">▍</span></div>
        </div>
    </under-page>
    <!-- What Free space would take away, by the last count, before it runs; its run then takes
         this page's place -->
    <under-page v-if="((free_step !== '') && ((containers !== null) || bad))" :key="free_step" :at="['free', free_step]" :name="free_title" says="What it takes away, step by step, by the last count: nothing is touched yet." :lost="(freeing === null)" :trouble="((containers === null) ? note : '')">
        <template #acts>
            <button type="button" class="primary" :disabled="(free_waits !== '')" @click="click_free_space_yes">Free space</button>
            <button type="button" @click="click_free_space_no">Cancel</button>
        </template>
        <div class="card dk-free">
            <p v-if="(free_waits !== '')" class="ask-note muted">{{ free_waits }}</p>
            <ol class="dk-free-steps">
                <li>
                    <code>down</code>
                    <span>its containers stop and go, and what they wrote and logged with them</span>
                    <b>{{ freeing_size('containers') }}</b>
                </li>
                <li>
                    <code>remove its old images</code>
                    <span>{{ free_old_said }}</span>
                    <b>{{ freeing_size('old') }}</b>
                    <ul v-if="(freeing.old.length > 0)" class="dk-free-images">
                        <li v-for="item of freeing.old" :key="item.id"><span :title="item.name">{{ image_short(item.name) }}</span> <span class="muted">{{ format_bytes(item.size) }}{{ shared_said(item.shared) }}</span></li>
                    </ul>
                </li>
                <li>
                    <code>up -d</code>
                    <span>from the images it runs now: nothing is pulled</span>
                </li>
            </ol>
            <p class="dk-free-sum"><template v-if="freeing.counted">Frees about <b>{{ freeing_size('all') }}</b>.</template><template v-else>{{ (disk_reading ? 'What it frees is being counted.' : 'What it frees could not be counted.') }}</template> Its volumes and its folder stay; it is down for the seconds between.</p>
        </div>
    </under-page>
</article>
`,
    components: {'docker-users': docker_users, 'file-manager': file_manager, 'items-view': items_view, terminal, 'under-page': under_page, 'unread-note': unread_note},
    // base        where the API is: GET base/containers, POST base/containers/<id>/<action>…
    // offline     true greys out everything that asks the machine
    // theme       light or dark, for the File Manager's editor and the Terminal
    // files_base  container -> where the File Manager's API for its files is; none, no Files
    // shell_url   container -> the websocket of a shell in it; none, no Shell
    // streams     where the host lists the streams it keeps, GET streams?base=…: a long action
    //             still running is shown again when the page opens; none, it is not looked for
    props: ['base', 'offline', 'theme', 'files_base', 'shell_url', 'streams'],
    data: function () {
        return {
            TABS,
            VIEWS,
            PRUNE_ASKS,
            RUN_AT,
            DISK_COLUMNS,
            SIZE_COLUMNS,
            tab: tab_named() || tab_kept(),
            containers: null,
            images: null,
            volumes: null,
            networks: null,
            // The prune being asked about: images, images-all, volumes or networks
            pruning: '',
            busy: false,
            note: '',
            bad: false,
            // The container being started, stopped or restarted, by id
            acting: '',
            // What docker holds on the disk (GET base/disk), the last count while the next is
            // made; why it was not counted
            disk: null,
            disk_reading: false,
            disk_error: '',
            // The projects whose disk is opened into its parts, by name
            parts_open: {},
            // The long action under way or last done: {title, phase, said, lines, progress, step,
            // began, ms}
            run: null,
            // Whether the host was asked for the runs it keeps: until then none is not said
            run_looked: false,
            // Ticks once a second while something runs, for its clock
            now: Date.now(),
            // The container or the volume whose files or shell are open: {key, at, title, subtitle,
            // files, start, home_title, shell, helper, views, what: files | shell}; `at` is its
            // address, `views` the ones it has, helper the volume whose helper container is
            // closed with it
            open: null,
            // The volume whose helper container is being started
            opening: '',
        };
    },
    computed: {
        // What the tab shown lists, null until it was read
        listed: function () {
            return this[this.tab];
        },
        files_able: function () {
            return typeof this.files_base === 'function';
        },
        shell_able: function () {
            return typeof this.shell_url === 'function';
        },
        views_able: function () {
            return (this.files_able ? ['files'] : []).concat(this.shell_able ? ['shell'] : []);
        },
        images_sorted: function () {
            return (this.images === null) ? [] : this.images.slice().sort((a, b) => (a.tags[0] || '~').localeCompare(b.tags[0] || '~') || (b.created_ms - a.created_ms));
        },
        // Each with its size from the disk's count, 'counting' while the first is made
        volumes_sorted: function () {
            const disk = this.disk;
            const counting = (disk === null) && this.disk_reading;
            const sized = (this.volumes === null) ? [] : this.volumes.map(v => Object.assign({}, v, {size: counting ? 'counting' : (((disk === null) || (typeof disk.volumes[v.name] !== 'number')) ? null : disk.volumes[v.name])}));
            return sized.sort((a, b) => a.name.localeCompare(b.name));
        },
        networks_sorted: function () {
            return (this.networks === null) ? [] : this.networks.slice().sort((a, b) => a.name.localeCompare(b.name));
        },
        // Whether the page of the run is the one open
        run_asked: function () {
            return page_under.is_open(RUN_AT);
        },
        run_title: function () {
            return (this.run === null) ? 'Run' : this.run.title;
        },
        run_none_said: function () {
            return (this.run === null) ? 'Nothing is under way here now.' : '';
        },
        // What is said under its title: the step it is on and the time so far while it runs,
        // then how it ended
        run_said: function () {
            const run = this.run;
            if (run === null) {
                return '';
            }
            if (run.phase !== 'running') {
                return `${run.said}${(run.ms === undefined) ? '' : ` · ${this.clock_text(run.ms)}`}`;
            }
            const step = (run.step === null) ? '' : `step ${run.step.at} of ${run.step.of}: ${run.step.name} · `;
            return `${step}${this.clock_text(this.now - run.began)}`;
        },
        // How far, as a share; a finished action stands full, whatever its last word said
        run_ratio: function () {
            const progress = this.run.progress;
            if (this.run.phase === 'done') {
                return 1;
            }
            return ((progress === null) || (progress.total === 0)) ? 0 : progress.done/progress.total;
        },
        // How far, in what it counts, and the time left at the rate so far
        run_progress_text: function () {
            const progress = this.run.progress;
            const said = [`${Math.round(this.run_ratio*100)}%`];
            if (progress.unit === 'bytes') {
                said.push(`${format_bytes(progress.done)} of ${format_bytes(progress.total)}`);
            }
            else {
                said.push(`${progress.done} of ${progress.total}`);
                if (progress.bytes > 0) {
                    said.push(`up to ${format_bytes(progress.bytes)} freed`);
                }
            }
            const ms = this.now - progress.since;
            const gone = progress.done - progress.from;
            if ((this.run.phase === 'running') && (gone > 0) && (ms > 2000) && (progress.done < progress.total)) {
                said.push(`~${this.clock_text(ms*(progress.total - progress.done)/gone)} left`);
            }
            return said.join(' · ');
        },
        // The project the address asks to free space of, as its step has it, '' for none
        free_step: function () {
            return ((page_under.at.length === 2) && (page_under.at[0] === 'free')) ? page_under.at[1] : '';
        },
        // What it would take away, by the last count: {project, old, containers, counted}; null
        // for a project that is not here, or that is not run from a folder
        freeing: function () {
            const group = this.groups.find(v => ((v.dir !== null) && (page_under.step_of(v.project) === this.free_step)));
            if (group === undefined) {
                return null;
            }
            const disk = this.disk_of(group.project);
            const containers = (disk === null) ? null : [disk.parts.written, disk.parts.logs].filter(v => (typeof v === 'number')).reduce((total, v) => total + v, 0);
            return {project: group.project, old: (disk === null) ? [] : disk.old, containers, counted: (disk !== null)};
        },
        free_title: function () {
            return `Free space: ${(this.freeing === null) ? this.free_step : this.freeing.project}`;
        },
        // What its old images are, as the step that removes them says
        free_old_said: function () {
            const count = this.freeing.old.length;
            if (this.freeing.counted === false) {
                return 'the versions of its images no container runs';
            }
            return (count === 0) ? 'none: every image of its repositories is one a container runs' : `${count} ${plural(count, 'version', 'versions')} of its images no container runs`;
        },
        // Why it cannot run now, '' when it can
        free_waits: function () {
            if (this.running_now) {
                return `${this.run.title} is running: this can once it is over.`;
            }
            return this.offline ? 'The machine is offline: this can once it is back.' : '';
        },
        // The list of what is open under the tab, '' with nothing open
        tab_under: function () {
            return tab_named();
        },
        // The container or the volume whose files or shell the address names, once its list is
        // read; null for none
        view_item: function () {
            const [kind, step, what] = page_under.at;
            const list = {containers: this.containers, volumes: this.volumes}[kind];
            if ((page_under.at.length !== 3) || (VIEWS[what] === undefined) || !list) {
                return null;
            }
            return list.find(v => page_under.step_of(v.name) === step) || null;
        },
        view_what: function () {
            return (this.view_item === null) ? '' : page_under.at[2];
        },
        running_now: function () {
            return (this.run !== null) && (this.run.phase === 'running');
        },
        summary: function () {
            if (this.containers === null) {
                return 'Containers';
            }
            const up = this.containers.filter(v => v.state === 'running').length;
            return `${this.containers.length} ${plural(this.containers.length, 'container', 'containers')}, ${up} running`;
        },
        // Every container in the order of its group, with what it holds on the disk of its own:
        // what it wrote over its image, and its log
        container_rows: function () {
            const disk = this.disk;
            return this.groups.flatMap(v => v.containers).map(function (item) {
                const own = ((disk === null) || (disk.containers[item.id] === undefined)) ? null : disk.containers[item.id];
                if (own === null) {
                    return Object.assign({}, item, {disk: {size: null, said: ''}});
                }
                const said = [`${format_bytes(own.written)} written over its image`].concat((own.log === null) ? [] : [`${format_bytes(own.log)} of log and settings`]);
                return Object.assign({}, item, {disk: {size: (own.written || 0) + (own.log || 0), said: said.join(', ')}});
            });
        },
        // Each project's count by its name
        disk_by_project: function () {
            return new Map((this.disk === null) ? [] : this.disk.projects.filter(v => (v.project !== null)).map(v => [v.project, v]));
        },
        // The biggest project, the full length of every project's bar
        disk_max: function () {
            return Math.max(1, ...Array.from(this.disk_by_project.values()).map(v => v.total));
        },
        // The machine's parts, in the colours of the bars
        disk_totals: function () {
            if (this.disk === null) {
                return [];
            }
            const totals = this.disk.totals;
            const parts = [
                {key: 'image', label: 'images', size: totals.images},
                {key: 'written', label: 'written', size: totals.written},
                {key: 'volumes', label: 'volumes', size: totals.volumes},
                {key: 'logs', label: 'logs', size: totals.logs},
                {key: 'folder', label: 'folders', size: totals.folders},
                {key: 'cache', label: 'build cache', size: totals.build_cache},
            ];
            return parts.filter(v => (typeof v.size === 'number') && ((v.key !== 'cache') || (v.size > 0)));
        },
        disk_all: function () {
            return Math.max(1, this.disk_totals.reduce((total, v) => total + v.size, 0));
        },
        disk_head: function () {
            if (this.disk === null) {
                return this.disk_reading ? 'Counting what docker holds on the disk…' : 'Disk';
            }
            return `${this.disk_reading ? 'Counting again · docker' : 'Docker'} holds ${format_bytes(this.disk_all)}`;
        },
        // What was left out of the count, and why, said once
        disk_missing: function () {
            if (this.disk === null) {
                return '';
            }
            const missing = this.disk.missing;
            const said = [];
            if (missing.logs !== null) {
                said.push(`logs not counted: ${missing.logs}`);
            }
            if (missing.folders !== null) {
                said.push(`a folder not counted: ${missing.folders}`);
            }
            return said.join('; ');
        },
        // Each compose project by its name, then everything that belongs to none
        groups: function () {
            const out = [];
            const by_project = {};
            const alone = [];
            for (const item of ((this.containers === null) ? [] : this.containers)) {
                if (item.project === null) {
                    alone.push(item);
                    continue;
                }
                if (by_project[item.project] === undefined) {
                    by_project[item.project] = {key: `p:${item.project}`, project: item.project, title: item.project, dir: item.dir, containers: []};
                    out.push(by_project[item.project]);
                }
                by_project[item.project].containers.push(item);
            }
            out.sort((a, b) => a.title.localeCompare(b.title));
            if (alone.length > 0) {
                out.push({key: 'alone', project: null, title: 'Not in a compose project', dir: null, containers: alone});
            }
            for (const group of out) {
                group.containers.sort((a, b) => ((a.state === 'running') === (b.state === 'running')) ? a.name.localeCompare(b.name) : ((a.state === 'running') ? -1 : 1));
                group.up = group.containers.filter(v => v.state === 'running').length;
                group.counts = `${group.up} of ${group.containers.length} running`;
            }
            return out;
        },
    },
    watch: {
        // A tab that failed while the machine was away is read again once it is back
        offline: function (value) {
            if ((value === false) && this.bad) {
                this.tabs_read();
            }
        },
        // A volume opened from a container's page, or a Back to it: its own list is under it
        tab_under: function (tab) {
            if ((tab !== '') && (tab !== this.tab)) {
                this.tab_open(tab);
            }
        },
        view_item: function () {
            this.view_follow();
        },
        view_what: function () {
            this.view_follow();
        },
        // Its page opened with no run held, by Forward or its address: the host may keep one.
        // Left once it is over, the run is put away; one still going stays in the tab's head
        run_asked: function (asked) {
            if (asked && (this.run === null)) {
                this.run_find();
            }
            else if ((asked === false) && (this.run !== null) && (this.run.phase !== 'running')) {
                this.run = null;
            }
        },
    },
    methods: {
        read: async function () {
            this.busy = true;
            try {
                const answer = await fetch(`${this.base}/containers`, {cache: 'no-store'});
                const outcome = await answer.json();
                if (answer.ok === false) {
                    this.report(outcome.error, true);
                    return;
                }
                this.containers = outcome.items;
                this.report('', false);
            }
            catch {
                this.report('the answer never came back', true);
            }
            finally {
                this.busy = false;
            }
        },
        container_act: async function (item, action) {
            this.acting = item.id;
            this.report(`${CONTAINER_DOING[action]} ${item.name}…`, false);
            try {
                const answer = await fetch(`${this.base}/containers/${encodeURIComponent(item.id)}/${action}`, {method: 'POST'});
                if (answer.ok === false) {
                    this.report((await answer.json()).error, true);
                    return;
                }
                this.report('', false);
            }
            catch {
                this.report('the answer never came back', true);
            }
            finally {
                this.acting = '';
                await this.read();
            }
        },
        // The steps run on the machine one after another; their output comes in as they print it
        project_act: function (project, action) {
            return this.run_stream(`${project} · ${ACTION_LABELS[action]}`, `${this.base}/projects/${encodeURIComponent(project)}/${action}`);
        },
        // An image pulled again under its name, its progress as it comes
        pull: function (item) {
            return this.run_stream(`pull ${item.tags[0]}`, `${this.base}/images/${encodeURIComponent(bare_id(item.id))}/pull`);
        },
        // A command on the machine whose answer is text written as it goes, shown as it comes
        // The answer is one JSON object a line: {text}, {progress}, {step, steps, name}, {end, said}
        // A long action, its lines read as it goes. A host that keeps streams answers where to
        // read them, and the action goes on there whatever this page does; one that does not
        // answers with the lines themselves.
        run_stream: async function (title, url) {
            const run = this.run_begin(title, Date.now());
            this.run_open();
            try {
                const asked = await fetch(url, {method: 'POST'});
                if (asked.ok === false) {
                    run.said = (await asked.json()).error;
                    run.phase = 'failed';
                    return;
                }
                const answer = (asked.status === 202) ? await fetch((await asked.json()).url, {cache: 'no-store'}) : asked;
                await this.run_follow(run, answer);
            }
            catch {
                run.phase = 'failed';
                run.said = 'the answer never came back';
            }
            finally {
                await this.run_over(run, Date.now());
            }
        },
        // A long action asked for before this page opened, from its first line: one still running
        // is said in the tab's head; the run's own page has the last one over too
        run_find: async function () {
            this.run_looked = false;
            const found = await this.run_kept();
            this.run_looked = true;
            if ((found === null) || (this.run !== null)) {
                return;
            }
            const run = this.run_begin(found.title, found.started_at);
            try {
                await this.run_follow(run, await fetch(found.url, {cache: 'no-store'}));
            }
            catch {
                run.phase = 'failed';
                run.said = 'the answer never came back';
            }
            finally {
                await this.run_over(run, (found.ended_at === null) ? Date.now() : found.ended_at);
            }
        },
        // The run of this machine the host has to show, as it lists it, or null: it keeps one for
        // a while after its end
        run_kept: async function () {
            if ((this.streams === undefined) || (this.streams === null)) {
                return null;
            }
            try {
                const answer = await fetch(`${this.streams}?base=${encodeURIComponent(this.base)}`, {cache: 'no-store'});
                const items = answer.ok ? (await answer.json()).items : [];
                const running = items.find(v => (v.ended_at === null));
                if (running !== undefined) {
                    return running;
                }
                return (this.run_asked && (items.length > 0)) ? items[items.length - 1] : null;
            }
            catch {
                // Nothing found is nothing shown
                return null;
            }
        },
        run_begin: function (title, began) {
            this.run = {title, phase: 'running', said: '', lines: [], progress: null, step: null, began};
            this.clock_start();
            return this.run;
        },
        // To the run's page; what Free space asked is answered, so its page is not gone back to
        run_open: function () {
            if (this.free_step === '') {
                page_under.open(RUN_AT, this.run.title);
                return;
            }
            page_under.replace(RUN_AT);
        },
        run_follow: async function (run, answer) {
            if (answer.ok === false) {
                run.said = (await answer.json()).error;
                run.phase = 'failed';
                return;
            }
            const reader = answer.body.getReader();
            const decoder = new TextDecoder();
            let held = '';
            for (;;) {
                const part = await reader.read();
                if (part.done) {
                    break;
                }
                held += decoder.decode(part.value, {stream: true});
                const lines = held.split('\n');
                held = lines.pop();
                for (const line of lines) {
                    this.run_line(run, line);
                }
            }
            this.run_line(run, held);
            if (run.phase === 'running') {
                run.phase = 'failed';
                run.said = 'the answer stopped before the end';
            }
        },
        run_over: async function (run, ended_at) {
            run.ms = ended_at - run.began;
            this.clock_stop();
            await this.tab_read();
        },
        run_line: function (run, line) {
            if (line.trim() === '') {
                return;
            }
            const item = JSON.parse(line);
            if (item.step !== undefined) {
                run.step = {at: item.step, of: item.steps, name: item.name};
            }
            if (item.progress !== undefined) {
                // The first word of progress is where the clock for its rate starts
                run.progress = Object.assign({since: (run.progress === null) ? Date.now() : run.progress.since, from: (run.progress === null) ? item.progress.done : run.progress.from}, item.progress);
            }
            if (item.text !== undefined) {
                run.lines.push(...String(item.text).split('\n'));
                this.output_end();
            }
            if (item.end !== undefined) {
                run.phase = item.end;
                run.said = item.said;
            }
        },
        // A clock for the run's page while it goes: the time so far, and what is left
        clock_start: function () {
            this.clock_stop();
            const self = this;
            this.clock = setInterval(function () {
                self.now = Date.now();
            }, 1000);
        },
        clock_stop: function () {
            if (this.clock !== undefined) {
                clearInterval(this.clock);
                this.clock = undefined;
            }
        },
        // "2m 05s", the short way a clock says it
        clock_text: function (ms) {
            const total = Math.max(0, Math.round(ms/1000));
            return (total < 60) ? `${total}s` : `${Math.floor(total/60)}m ${String(total % 60).padStart(2, '0')}s`;
        },
        tab_open: function (tab) {
            this.tab = tab;
            tab_keep(tab);
            this.pruning = '';
            this.report('', false);
            this.tab_read();
        },
        // The tab shown, then the lists of the others not read yet: each tab has its count from
        // the start, and its list is there when it is opened
        tabs_read: async function () {
            await this.tab_read();
            if (this.bad) {
                return;
            }
            for (const tab of TABS.map(v => v.value).filter(v => (this[v] === null))) {
                try {
                    const answer = await fetch(`${this.base}/${tab}`, {cache: 'no-store'});
                    if (answer.ok && (this[tab] === null)) {
                        this[tab] = (await answer.json()).items;
                    }
                }
                catch {
                    // Its tab reads it again when it is opened, and says what went wrong
                }
            }
        },
        // What the tab shown lists, read again; the containers and the volumes with the disk
        tab_read: async function () {
            if ((this.tab === 'containers') || (this.tab === 'volumes')) {
                this.disk_read();
            }
            if (this.tab === 'containers') {
                await this.read();
                return;
            }
            const tab = this.tab;
            this.busy = true;
            try {
                const answer = await fetch(`${this.base}/${tab}`, {cache: 'no-store'});
                const outcome = await answer.json();
                if (answer.ok === false) {
                    this.report(outcome.error, true);
                    return;
                }
                this[tab] = outcome.items;
            }
            catch {
                this.report('the answer never came back', true);
            }
            finally {
                this.busy = false;
            }
        },
        remove: async function (kind, key) {
            this.acting = key;
            this.report(`removing ${(kind === 'images') ? key.slice(0, 12) : key}…`, false);
            try {
                const answer = await fetch(`${this.base}/${kind}/${encodeURIComponent(key)}/remove`, {method: 'POST'});
                this.report(answer.ok ? '' : (await answer.json()).error, (answer.ok === false));
            }
            catch {
                this.report('the answer never came back', true);
            }
            finally {
                this.acting = '';
            }
            await this.tab_read();
        },
        // One thing at a time on the machine, so its page can say how far it is
        prune: function (asked) {
            this.pruning = '';
            const kind = asked.replace(/-all$/, '');
            return this.run_stream(PRUNE_TITLES[asked], `${this.base}/${kind}/prune${asked.endsWith('-all') ? '?all=1' : ''}`);
        },
        count_of: function (tab) {
            const list = this[tab];
            return (list === null) ? '' : list.length;
        },
        short_id: function (id) {
            return id.replace(/^sha256:/, '').slice(0, 12);
        },
        format_bytes,
        bare_id,
        // How long ago, in its one biggest unit
        ago: function (ms) {
            const total = Math.max(0, Math.round((Date.now() - ms)/1000));
            const units = [[86400*365, 'y'], [86400, 'd'], [3600, 'h'], [60, 'm']];
            for (const [size, letter] of units) {
                if (total >= size) {
                    return `${Math.floor(total/size)}${letter} ago`;
                }
            }
            return `${total}s ago`;
        },
        // The newest line in view, as a terminal keeps it
        output_end: function () {
            const self = this;
            this.$nextTick(function () {
                if (self.$refs.output) {
                    self.$refs.output.scrollTop = self.$refs.output.scrollHeight;
                }
            });
        },
        // The own page of a container, a volume or a network, from another thing's
        thing_open: function (kind, item) {
            page_under.open([kind, page_under.step_of(item.name)], (kind === 'volumes') ? this.volume_label(item.name) : item.name);
        },
        container_show: function (name) {
            this.thing_open('containers', {name});
        },
        // The volumes or the networks a container uses, as their own lists say it
        used_from: function (kind, item) {
            return (this[kind] === null) ? [] : this[kind].filter(v => v.used_by.includes(item.name));
        },
        // "used by web, db and 3 more", or `none` where nobody is
        users_said: function (names, word, none) {
            if (names.length === 0) {
                return none;
            }
            return `${word} ${names.slice(0, 3).join(', ')}${(names.length > 3) ? ` and ${names.length - 3} more` : ''}`;
        },
        // An image by its first name; one a newer pull took the names of has none
        image_name: function (item) {
            return (item.tags.length === 0) ? '<none>' : item.tags[0];
        },
        // What the address names is opened: by a click, which made it ready before, by Back, or
        // by a link somebody was sent. Once it names it no more, it is let go.
        view_follow: async function () {
            const item = this.view_item;
            if (item === null) {
                this.close_open();
                return;
            }
            const [kind, step, what] = page_under.at;
            const key = (kind === 'volumes') ? `volume-${item.name}` : item.id;
            if ((this.open !== null) && (this.open.key === key) && this.open.views.includes(what)) {
                Object.assign(this.open, {what, at: [kind, step, what]});
                return;
            }
            if (kind === 'containers') {
                this.open = ((item.state === 'running') && this.views_able.includes(what)) ? this.container_view(item, what) : null;
            }
            else if (this.opening === '') {
                await this.volume_open(item, what);
            }
            // No way in: its own page says so, or why
            if ((this.open === null) && (this.opening === '') && page_under.is_open([kind, step, what])) {
                page_under.replace([kind, step]);
            }
        },
        view_open: function (what) {
            page_under.open(this.open.at.slice(0, 2).concat([what]), VIEWS[what]);
        },
        container_open: async function (item, what) {
            if ((what === 'files') && (await this.files_check(this.files_base(item), '') === false)) {
                return;
            }
            // Another page may be up since the click
            if (this.$el.isConnected === false) {
                return;
            }
            this.open = this.container_view(item, what);
            page_under.open(this.open.at, VIEWS[what]);
        },
        container_view: function (item, what) {
            return {
                key: item.id,
                at: ['containers', page_under.step_of(item.name), what],
                title: item.name,
                subtitle: item.image,
                files: this.files_able ? this.files_base(item) : null,
                start: '',
                home_title: 'The container\'s working folder',
                shell: this.shell_able ? this.shell_url(item) : null,
                helper: null,
                views: this.views_able,
                what,
            };
        },
        // How a volume's files are reached: through a running container that mounts it, at the
        // path it sees them under; or else through a helper container started to mount it. The
        // folder on the machine is not used: a rootful docker keeps it where only root may look.
        volume_way: function (item) {
            if (this.files_able === false) {
                return null;
            }
            const mount = Array.isArray(item.mounts) ? item.mounts.find(v => v.running) : undefined;
            if (mount === undefined) {
                return {helper: true, subtitle: `through a helper container, at ${HELPER_PATH}`, mount: null};
            }
            return {helper: false, subtitle: `through ${mount.name}, at ${mount.destination}`, mount};
        },
        volume_open: async function (item, what) {
            const way = this.volume_way(item);
            if (way === null) {
                return;
            }
            let id = (way.mount === null) ? null : way.mount.id;
            let start = (way.mount === null) ? HELPER_PATH : way.mount.destination;
            if (way.helper) {
                this.opening = item.name;
                this.report('starting a helper container that mounts the volume…', false);
                try {
                    const answer = await fetch(`${this.base}/volumes/${encodeURIComponent(item.name)}/open`, {method: 'POST'});
                    const outcome = await answer.json();
                    if (answer.ok === false) {
                        this.report(outcome.error, true);
                        return;
                    }
                    id = outcome.id;
                    start = outcome.path;
                    this.report('', false);
                }
                catch {
                    this.report('the answer never came back', true);
                    return;
                }
                finally {
                    this.opening = '';
                }
            }
            if ((await this.files_check(this.files_base({id}), start) === false) || (this.$el.isConnected === false)) {
                if (way.helper) {
                    fetch(`${this.base}/volumes/${encodeURIComponent(item.name)}/close`, {method: 'POST'}).catch(function () {});
                }
                return;
            }
            this.open = {
                key: `volume-${item.name}`,
                at: ['volumes', page_under.step_of(item.name), what],
                title: `volume ${this.volume_label(item.name)}`,
                subtitle: way.subtitle,
                files: this.files_base({id}),
                start,
                home_title: way.helper ? 'The helper container\'s root' : `${way.mount.name}'s working folder`,
                shell: this.shell_able ? this.shell_url({id}) : null,
                helper: way.helper ? item.name : null,
                views: this.views_able,
                what,
            };
            page_under.open(this.open.at, VIEWS[what]);
        },
        // Whether the folder can be read at all, asked before the File Manager is shown: a folder
        // that refuses says so where its button is, and the page stays
        files_check: async function (files, start) {
            this.report('looking in…', false);
            try {
                const answer = await fetch(`${files}?path=${encodeURIComponent(start)}`, {cache: 'no-store'});
                if (answer.ok === false) {
                    this.report(`no way in: ${(await answer.json()).error}`, true);
                    return false;
                }
                this.report('', false);
                return true;
            }
            catch {
                this.report('the answer never came back', true);
                return false;
            }
        },
        // Its files and its shell let go; a helper container goes with the volume it was opened for
        close_open: function () {
            const helper = (this.open === null) ? null : this.open.helper;
            this.open = null;
            if ((helper !== null) && (helper !== undefined)) {
                fetch(`${this.base}/volumes/${encodeURIComponent(helper)}/close`, {method: 'POST'}).catch(function () {});
            }
        },
        // An anonymous volume's name is 64 characters of hex: the first twelve say it
        volume_label: function (name) {
            return /^[0-9a-f]{64}$/.test(name) ? `${name.slice(0, 12)}…` : name;
        },
        click_back_to_docker: function () {
            page_under.leave();
        },
        click_free_space: function (project) {
            page_under.open(['free', page_under.step_of(project)], `Free space: ${project}`);
        },
        click_free_space_yes: function () {
            this.project_act(this.freeing.project, 'free');
        },
        click_free_space_no: function () {
            page_under.leave();
        },
        // What a step of Free space would take away, by the last count
        freeing_size: function (part) {
            const freeing = this.freeing;
            if (freeing.counted === false) {
                return this.disk_reading ? 'counting…' : 'not counted';
            }
            const old = freeing.old.reduce((total, v) => total + v.size, 0);
            const sizes = {containers: freeing.containers, old, all: old + (freeing.containers || 0)};
            return (typeof sizes[part] === 'number') ? format_bytes(sizes[part]) : 'not counted';
        },
        shared_said,
        plural,
        // What docker holds on the disk, read beside the list: a count that may take a while
        // (docker weighs every volume, the host counts folders), so the list does not wait
        // for it, and the last one stays in view while the next is made
        disk_read: async function () {
            if (this.disk_reading) {
                return;
            }
            this.disk_reading = true;
            this.disk_error = '';
            try {
                const answer = await fetch(`${this.base}/disk`, {cache: 'no-store'});
                const outcome = await answer.json();
                if (answer.ok === false) {
                    this.disk_error = outcome.error;
                    return;
                }
                this.disk = outcome;
            }
            catch {
                this.disk_error = 'the answer never came back';
            }
            finally {
                this.disk_reading = false;
            }
        },
        // A project's count, null before there is one
        disk_of: function (project) {
            return this.disk_by_project.has(project) ? this.disk_by_project.get(project) : null;
        },
        // A project's disk part by part, each with what it is: its image counted whole, the
        // other projects that use it too
        parts_of: function (project) {
            const disk = this.disk_of(project);
            const out = [
                {key: 'image', label: 'image', size: disk.parts.image, said: disk.images.map(v => `${image_short(v.name)}${shared_said(v.shared)}`).join(', ')},
                {key: 'old', label: 'old images', size: disk.parts.old, said: (disk.old.length === 0) ? 'none: no other version of its images is left' : `${disk.old.map(v => `${image_short(v.name)} ${format_bytes(v.size)}${shared_said(v.shared)}`).join(', ')}; no container runs them, and Free space removes them`},
                {key: 'written', label: 'written', size: disk.parts.written, said: 'what its containers wrote over the image: each one\'s own overlay layer'},
            ];
            if (disk.volumes.length > 0) {
                out.push({key: 'volumes', label: 'volumes', size: disk.parts.volumes, said: disk.volumes.map(v => `${this.volume_label(v.name)}${shared_said(v.shared)}`).join(', ')});
            }
            out.push({key: 'logs', label: 'logs', size: disk.parts.logs, said: 'its containers\' logs and settings, in docker\'s own folder'});
            if (disk.dir !== null) {
                out.push({key: 'folder', label: 'folder', size: disk.parts.folder, said: `${disk.dir}${(disk.unread > 0) ? ` (and ${disk.unread} ${plural(disk.unread, 'folder', 'folders')} in it only root may read)` : ''}`});
            }
            return out;
        },
        parts_title: function (project) {
            return this.parts_of(project).map(v => `${v.label} ${(v.size === null) ? 'not counted' : format_bytes(v.size)}`).join('\n');
        },
        parts_toggle: function (project) {
            this.parts_open[project] = (this.parts_open[project] !== true);
        },
        // A bar's pieces, each as long as its share of the whole; one too small to see is a sliver
        disk_segments: function (parts, full) {
            return parts.filter(v => (typeof v.size === 'number') && (v.size > 0)).map(v => ({key: v.key, share: Math.max(0.8, (v.size/full)*100)}));
        },
        // The name compose gives a container by itself, project, service and number: the row's
        // service says it already
        name_default: function (item) {
            const parts = [item.project, item.service].map(v => String(v).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
            return new RegExp(`^${parts[0]}[-_]${parts[1]}[-_]\\d+$`).test(item.name);
        },
        image_short,
        // A group of the containers by its compose project, null for those of none
        group_of: function (project) {
            return this.groups.find(v => (v.project === project));
        },
        // Its status as the kit's pill: running green, restarting orange, failed red, else grey
        tone_of: function (item) {
            return {running: 'run', starting: 'busy', failed: 'bad'}[this.dot_of(item)] || 'idle';
        },
        dot_of: function (item) {
            if (item.state === 'running') {
                return 'running';
            }
            if (item.state === 'restarting') {
                return 'starting';
            }
            if ((item.state === 'dead') || ((item.state === 'exited') && (/\(0\)/.test(item.status) === false))) {
                return 'failed';
            }
            return '';
        },
        // The head's note is work going on, or what failed: work done clears it
        report: function (note, bad) {
            this.note = note;
            this.bad = bad;
        },
    },
    mounted: function () {
        this.tabs_read();
        this.run_find();
    },
    // A helper container is not left behind by a page that goes elsewhere
    unmounted: function () {
        this.close_open();
    },
};

// Where a helper container sees the volume it was started for
const HELPER_PATH = '/volume';

// The tab last shown, kept for the page whichever machine it shows next, and for a reload
const TAB_KEY = 'docker.tab';
let tab_last = null;

// What each project action is called on the screen
const ACTION_LABELS = {update: 'update', recreate: 'down and up', free: 'free space'};

// What opens of a container, or of a volume through one, by its word in the address
const VIEWS = {files: 'Files', shell: 'Shell'};

// The address of a long action's page, one of them at a time
const RUN_AT = ['run'];

// The four lists of a machine's docker, as the tabs show them
const TABS = [
    {value: 'containers', label: 'Containers'},
    {value: 'images', label: 'Images'},
    {value: 'volumes', label: 'Volumes'},
    {value: 'networks', label: 'Networks'},
];

// The containers' own column: what each holds on the disk; its project's total in line with it
const DISK_COLUMNS = [{at: 4, key: 'disk', label: 'Disk', align: 'right'}];
// The volumes': each one's size, sortable
const SIZE_COLUMNS = [{at: 1, key: 'size', label: 'Size', align: 'right', sort: true}];

// What the bar says while a container's action is under way
const CONTAINER_DOING = {start: 'starting', stop: 'stopping', restart: 'restarting', remove: 'removing'};

// What each prune is called on its page while it runs
const PRUNE_TITLES = {
    'images': 'Removing dangling images',
    'images-all': 'Removing unused images',
    'volumes': 'Removing unused volumes',
    'networks': 'Removing unused networks',
};

// What each prune asks before it removes anything
const PRUNE_ASKS = {
    'images': 'Remove every image with no name left?',
    'images-all': 'Remove every image no container was made from?',
    'volumes': 'Remove every volume no container mounts, with what is in it?',
    'networks': 'Remove every network no container is on?',
};

// The list the address names a thing of; '' when it names none. A project's Free space is asked
// from the containers
function tab_named()
{
    const name = (page_under.at[0] === 'free') ? 'containers' : page_under.at[0];
    return TABS.some(v => (v.value === name)) ? name : '';
}

function tab_kept()
{
    if (tab_last === null) {
        try {
            tab_last = localStorage.getItem(TAB_KEY);
        }
        catch {
            tab_last = null;
        }
    }
    return TABS.some(v => v.value === tab_last) ? tab_last : 'containers';
}

function tab_keep(tab)
{
    tab_last = tab;
    try {
        localStorage.setItem(TAB_KEY, tab);
    }
    catch {
        // A browser that keeps nothing still keeps the tab for as long as the page is open
    }
}

function plural(count, one, many)
{
    return (count === 1) ? one : many;
}

// An image's name without the registry it came from and its digest, as a row says it: a
// registry's host has a dot or a port, or is localhost; docker hub's own are library/
function image_short(name)
{
    const parts = name.replace(/@sha256:[0-9a-f]+$/, '').split('/');
    if ((parts.length > 1) && (/[.:]/.test(parts[0]) || (parts[0] === 'localhost'))) {
        parts.shift();
    }
    if ((parts.length === 2) && (parts[0] === 'library')) {
        parts.shift();
    }
    return parts.join('/');
}

// The other projects that use an image or a volume too, null for containers in none
function shared_said(shared)
{
    if (shared.length === 0) {
        return '';
    }
    return ` (also ${shared.map(v => ((v === null) ? 'containers in no project' : v)).join(' and ')})`;
}

// An image's id without its "sha256:", the way the engine takes it in an address too
function bare_id(id)
{
    return id.replace(/^sha256:/, '');
}

function format_bytes(bytes)
{
    if (typeof bytes !== 'number') {
        return 'unknown';
    }
    const names = ['B', 'KB', 'MB', 'GB', 'TB', 'PB'];
    const step = Math.min(names.length - 1, Math.max(0, Math.floor(Math.log(Math.max(1, bytes))/Math.log(1024))));
    const value = bytes/Math.pow(1024, step);
    return `${value.toFixed(((step === 0) || (value >= 100)) ? 0 : 1)}${names[step]}`;
}

export default docker;
