import GROUP_HUES from '/group_hues.js';
import REMOTE_TABS from '/remote_tabs.js';
import chips_follow from '/chips_follow.js';
import head_fill from '/head_fill.js';
import page_top from '/page_top.js';
import page_under from '/page_under.js';
import press_keep from '/press_keep.js';
import sqlite_file_act from 'data_browser/sqlite_file_act.js';
import under_crumbs from '/under_crumbs.js';
import under_room from '/under_room.js';
import {createApp, markRaw} from 'vue';

const THEME_KEY = 'module-host.theme';

// What each module's component is given here, from this computer (its name, user, cores and
// addresses), the page's theme and the folder Files opens first: its API is /api/<key>, as
// serviceman gives it a machine's
const MODULE_PROPS = {
    processes: v => ({base: '/api/processes', cores: v.machine.cores}),
    disks: () => ({base: '/api/disks'}),
    packages: () => ({base: '/api/packages'}),
    vulnerabilities: () => ({base: '/api/vulnerabilities'}),
    docker: function (v) {
        return {
            base: '/api/docker',
            theme: v.theme,
            streams: '/api/v1/streams',
            // A container's files, the File Manager's API over a disk inside it
            files_base: vv => `/api/docker/containers/${vv.id}/fs`,
            // A shell in a container, the Terminal module's websocket
            shell_url: vv => `/api/shell?container=${vv.id}`,
        };
    },
    // Browse on a SQLite file, which this page opens in place of Files
    file_manager: v => ({base: '/api/file_manager', theme: v.theme, title: v.machine.hostname, user: v.machine.user, home_title: `The home folder of ${v.machine.user}`, disk: v.machine.hostname, targets: [], start: v.folder, acts: [(v.machine.sqlite_refusal === null) ? sqlite_file_act : Object.assign({}, sqlite_file_act, {refusal: v.machine.sqlite_refusal})]}),
    // The control page's own terminal tabs, around the Terminal module's pane
    terminal: v => ({view: {name: v.machine.hostname, title: v.machine.hostname}, theme: v.theme, base: '/api/terminal'}),
    firewall: v => ({base: '/api/firewall', addresses: v.machine.addresses}),
    volumes: v => ({machines: [{name: v.machine.hostname, title: v.machine.hostname, base: '/api/volumes', offline: false, user: v.machine.user}]}),
};

// What the head on top says of each module: a line of what it is, and its picture, the one the tab
// of a machine's page has
const MODULE_HEADS = {
    processes: {tab: 'processes', says: 'What runs on this computer, each under what started it'},
    disks: {tab: 'disks', says: 'What is mounted here, and the room left on each'},
    packages: {tab: 'packages', says: 'What is installed here, and what waits for an upgrade'},
    vulnerabilities: {tab: 'vulnerabilities', says: 'The critical CVEs that hit this computer, and what mends each'},
    docker: {tab: 'docker', says: 'The containers of this computer, its images, volumes and networks'},
    file_manager: {tab: 'files', says: 'The files of this computer, from your home folder'},
    terminal: {tab: 'shell', says: 'Shells of this computer, which go on when the page is closed'},
    firewall: {tab: 'firewall', says: 'What this computer listens on, and what ufw lets through'},
    volumes: {tab: 'disks', says: 'Encrypted folders of this computer, closed after a reboot'},
};

// The modules whose page half is a part of a page on serviceman's (Volumes is a section of
// Storage), and is given that page's article here, so it stands where the others do
const WITHIN_PAGE = ['volumes'];

// serviceman's modules on this computer: one at a time beside the list of them, each loaded
// from its own page half the first time it is opened; every module's styles from the start,
// since one module opens another inside it (Docker a container's files and its shell). What a
// module opens under its list has the list's place, with its own address and the way back over it.
// The head on top is the one every page of serviceman's has (page_top).
const module_host = {
    template: `
<div class="mh-head">
    <b>{{ ((machine === null) ? 'This computer' : machine.hostname) }}</b>
    <span class="muted">this computer, no serviceman</span>
    <button type="button" class="mh-theme" :title="('Theme: ' + theme)" :aria-label="('Theme: ' + theme)" @click="theme_flip">
        <svg v-if="(theme === 'light')" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>
        <svg v-else viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5z"/></svg>
    </button>
</div>
<div class="mh-body">
    <div class="mh-nav">
        <button v-for="item in listed" :key="item.key" type="button" :class="{on: (item.key === key)}" @click="open(item.key, [])">{{ item.title }}</button>
    </div>
    <div class="mh-main">
        <template v-if="(key !== null)">
            <page-top category="" :trail="crumbs" :title="(crumbs.at(-1).title || crumbs.at(-1).label)" :tile="tile" :lost="(under_shown && (under_lost || (under_trouble !== '')))" @go="crumb_go"/>
            <head-fill v-if="(browse === null)" :says="MODULE_HEADS[key].says"/>
        </template>
        <div ref="room" class="mh-room" :class="{'has-under': under_shown}">
            <under-room :shown="under_shown" :lost="under_lost" :trouble="under_trouble" :list="list_name" @back="under_leave"/>
            <p v-if="(error !== '')" class="bad">{{ error }}</p>
            <p v-else-if="((loaded === null) || (machine === null))" class="muted">Loading…</p>
            <component v-else-if="(browse !== null)" :is="loaded" :key="browse.path" :place="browse" :view="machine_view" api="/api/data_browser" @place="browse_keep"/>
            <article v-else-if="WITHIN_PAGE.includes(key)" class="list">
                <component :is="loaded" :key="key" v-bind="props"/>
            </article>
            <component v-else :is="loaded" :key="key" v-bind="props" @act="act_take"/>
        </div>
    </div>
</div>
`,
    components: {'head-fill': head_fill, 'page-top': page_top, 'under-room': under_room},
    data: function () {
        // browse: a SQLite file of this computer open, {page: 'file', remote, path, collection},
        // in place of Files, which stays lit; null for none. folder: the one Files opens first.
        // list_top: where the list was scrolled while something is open in its place.
        return {MODULE_HEADS, WITHIN_PAGE, modules: [], machine: null, key: null, loaded: null, error: '', browse: null, folder: '', list_top: 0, theme: document.documentElement.dataset.theme};
    },
    computed: {
        props: function () {
            const make = MODULE_PROPS[this.key];
            return (make === undefined) ? {} : make({machine: this.machine, theme: this.theme, folder: this.folder});
        },
        // The modules of the list: Data opens from Files, on a file
        listed: function () {
            return this.modules.filter(v => v.listed);
        },
        // This computer as a SQLite file's page names its machine: always there, its page is
        machine_view: function () {
            return {name: this.machine.hostname, title: this.machine.hostname, phase: 'online'};
        },
        // The module open, as the list of them calls it
        title_now: function () {
            const module = this.modules.find(v => v.key === this.key);
            return (module === undefined) ? '' : module.title;
        },
        // What the list is called that something open goes back to: a file's table, or the module
        list_name: function () {
            return ((this.browse === null) || (this.browse.collection === '')) ? this.title_now : this.browse.collection;
        },
        under_shown: function () {
            return (page_under.at.length > 0);
        },
        under_lost: function () {
            return page_under.lost;
        },
        under_trouble: function () {
            return page_under.trouble;
        },
        // The module, or Files and the file browsed from it, then what is open under its list
        crumbs: function () {
            if (this.browse === null) {
                return under_crumbs([{label: this.title_now, to: null}], page_under);
            }
            const file = this.browse.path.slice(this.browse.path.lastIndexOf('/') + 1);
            return under_crumbs([{label: this.title_now, to: {page: 'folder'}}, {label: file, to: null}], page_under);
        },
        // The picture of the head: the module's, and of what is open in it
        tile: function () {
            const {icon} = REMOTE_TABS.find(v => v.key === MODULE_HEADS[this.key].tab);
            return {icon, letter: '', hue: GROUP_HUES.Remotes, machine: null};
        },
        // The address: the module and what is open under its list, #docker/containers/web, or a
        // SQLite file's data, #browse=<path>&collection=<table>, and a row of it,
        // &under=<its step>. A reload opens it again
        address: function () {
            const under = page_under.at.map(v => encodeURIComponent(v));
            if (this.browse === null) {
                return `#${[this.key].concat(under).join('/')}`;
            }
            const collection = (this.browse.collection === '') ? '' : `&collection=${encodeURIComponent(this.browse.collection)}`;
            return `#browse=${encodeURIComponent(this.browse.path)}${collection}${under.map(v => `&under=${v}`).join('')}`;
        },
    },
    watch: {
        // Each thing opened is a step the browser's Back goes back through; a table of a file's
        // data takes the place of the one before it
        address: function (address) {
            if (address === location.hash) {
                return;
            }
            const is_done = page_under.replaces;
            page_under.replaces = false;
            if (is_done && (history.state !== null) && (history.state.list === address)) {
                history.back();
                return;
            }
            const is_table = [address, location.hash].every(v => v.startsWith('#browse=') && (v.includes('&under=') === false));
            if (is_done || is_table) {
                history.replaceState(history.state, '', address);
                return;
            }
            const is_in = ['/', '&under='].some(v => address.startsWith(`${location.hash}${v}`));
            history.pushState(is_in ? {list: location.hash} : null, '', address);
        },
        // What is open begins at its top, and the list is where it was after it
        under_shown: async function (shown) {
            const room = this.$refs.room;
            if (shown) {
                this.list_top = room.scrollTop;
            }
            await this.$nextTick();
            room.scrollTo(0, shown ? 0 : this.list_top);
        },
    },
    methods: {
        // The module `key`, its component on first use, with `under` open under its list
        open: async function (key, under) {
            page_under.back_to(under);
            if ((key === this.key) && (this.browse === null) && (this.loaded !== null)) {
                return;
            }
            this.key = key;
            this.loaded = null;
            this.error = '';
            this.browse = null;
            this.list_top = 0;
            try {
                const found = await import(this.modules.find(v => v.key === key).page);
                if ((key === this.key) && (this.browse === null)) {
                    this.loaded = markRaw(found.default);
                }
            }
            catch (error) {
                this.error = `Could not load ${key}: ${error.message}`;
            }
        },
        // What the address says, or the first module when it names none
        address_open: function () {
            const asked = location.hash.slice(1);
            const query = new URLSearchParams(asked);
            if (query.get('browse')) {
                this.file_browse(query.get('browse'), query.get('collection') || '', query.getAll('under'));
                return;
            }
            const [key, ...under] = asked.split('/').filter(v => v !== '').map(step_read);
            if (this.listed.some(v => v.key === key)) {
                this.open(key, under);
                return;
            }
            history.replaceState(null, '', `#${this.listed[0].key}`);
            this.open(this.listed[0].key, []);
        },
        crumb_go: function (to) {
            if (to.page === 'folder') {
                this.folder_open(this.browse.path.slice(0, this.browse.path.lastIndexOf('/')) || '/');
                return;
            }
            page_under.back_to(to.at);
        },
        under_leave: function () {
            page_under.leave();
        },
        // A SQLite file's data, its Browse clicked in Files, or its address: Data's component in
        // place of Files, which its folder goes back to, with `under` open under the table. The
        // file open stays as it is under a row of it, and is there again as it was left
        file_browse: async function (file, collection, under) {
            const is_open = (this.browse !== null) && (this.browse.path === file) && (this.loaded !== null);
            page_under.back_to(under);
            this.browse = {page: 'file', remote: this.machine.hostname, path: file, collection};
            if (is_open) {
                return;
            }
            this.key = 'file_manager';
            this.loaded = null;
            this.error = '';
            this.list_top = 0;
            try {
                const found = await import(this.modules.find(v => v.key === 'data_browser').page);
                // Unless another module was opened meanwhile
                if ((this.browse !== null) && (this.browse.path === file)) {
                    this.loaded = markRaw(found.default);
                }
            }
            catch (error) {
                this.error = `Could not load the data browser: ${error.message}`;
            }
        },
        act_take: function (event) {
            if (event.act === 'browse') {
                this.file_browse(event.path, '', []);
            }
        },
        browse_keep: function (place) {
            this.browse = place;
        },
        folder_open: function (folder) {
            this.folder = folder;
            this.open('file_manager', []);
        },
        theme_flip: function () {
            this.theme = (this.theme === 'light') ? 'dark' : 'light';
            document.documentElement.dataset.theme = this.theme;
            try {
                localStorage.setItem(THEME_KEY, this.theme);
            }
            catch {
                // this page only
            }
        },
    },
    mounted: async function () {
        try {
            const [modules, machine] = await Promise.all(['/api/modules', '/api/machine'].map(answer_read));
            this.modules = modules;
            this.machine = machine;
            for (const item of modules) {
                const link = document.createElement('link');
                link.rel = 'stylesheet';
                link.href = `/_/${item.key}/${item.key}.css`;
                document.head.appendChild(link);
            }
        }
        catch (error) {
            this.error = `Could not read this computer: ${error.message}`;
            return;
        }
        this.address_open();
        window.addEventListener('popstate', this.address_open);
    },
};

// A step of the address as it was written, or as it stands when it is not one of ours
function step_read(step)
{
    try {
        return decodeURIComponent(step);
    }
    catch {
        return step;
    }
}

// A refusal says why: a browser that has not the key is told to open the address module-host printed
async function answer_read(url)
{
    const answer = await fetch(url, {cache: 'no-store'});
    const outcome = await answer.json();
    if (answer.ok === false) {
        throw new Error(outcome.error);
    }
    return outcome;
}

// The control the reader presses stays where it is, whatever its press changes around it
press_keep(document);
chips_follow(document);

createApp(module_host).mount('#app');
