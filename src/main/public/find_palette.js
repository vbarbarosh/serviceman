import CATEGORIES from './categories.js';
import board_host from './board_host.js';
import control_call from './control_call.js';
import is_service_of from './is_service_of.js';
import remote_dot from './remote_dot.js';
import remote_state_text from './remote_state_text.js';
import remote_tabs_of from './remote_tabs_of.js';
import remote_title_of from './remote_title_of.js';
import service_dot from './service_dot.js';
import service_machine_of from './service_machine_of.js';
import service_state_word from './service_state_word.js';
import service_tab_allowed from './service_tab_allowed.js';
import tailnet_name_of from './tailnet_name_of.js';

// Ctrl K: one box that finds anything on the page by the words it carries, in any order — a
// service by its name, address or image, a machine by its hostname, a folder by its path, a board
// by its address or an app on it, a database by its name or its server's, a page by its name or
// what is done on it — and says what kind of thing each hit is. Enter opens the page the hit
// belongs to.
const KINDS = [
    {value: 'remote', label: 'Remotes', title: 'Remotes'},
    {value: 'service', label: 'Services', title: 'Services'},
    {value: 'board', label: 'Boards', title: 'Boards'},
    {value: 'database', label: 'Databases', title: 'Databases'},
    {value: 'address', label: 'Addresses', title: 'Addresses'},
    {value: 'folder', label: 'Storage', title: 'Storage'},
    {value: 'page', label: 'Pages', title: 'Pages'},
];

// The pages that are no category's own list: the one of updates, and the form of each new thing
const PAGES = [
    {name: 'Updates', says: 'What each machine has to install, and which one wants a restart', path: '/remotes/updates'},
    {name: 'New service', says: 'an image, a program, a folder of files, or what already runs', path: '/services/new'},
    {name: 'New remote', says: 'add a machine: a command to run on it once', path: '/remotes/new'},
    {name: 'New database', says: 'a server on a machine of yours, or one more in it', path: '/databases/new'},
    {name: 'New shared folder', says: 'one folder, the same on every machine that mounts it', path: '/shared-folders/new'},
    {name: 'New mount', says: 'a folder of one machine, mounted on another', path: '/mounts/new'},
    {name: 'New forward', says: 'a port or a socket of one machine, brought to another', path: '/forwards/new'},
    {name: 'New door name', says: 'a public name, a domain, and what answers it', path: '/networking/new'},
    {name: 'New wall', says: 'how visitors sign in', path: '/authwall/new'},
    {name: 'New secret', says: 'a password or a key, given to the services that need it', path: '/secrets/new'},
    {name: 'New token', says: 'for an agent or a script, with the rights it has', path: '/tokens/new'},
    {name: 'New load test', says: 'many users at once, sent at a service', path: '/load-tests/new'},
];

// What is done on a machine's page or a service's, for who types that and not its name
const WORDS_BY_TAB = {
    overview: 'charts cpu memory',
    files: 'folders upload download copy',
    logs: 'lines errors',
    settings: 'title rename remove',
    shell: 'terminal console command',
    docker: 'containers images volumes networks',
    firewall: 'open ports',
    processes: 'kill running top',
    disks: 'space full smart',
    packages: 'apt install',
    vulnerabilities: 'cve fixes',
    configure: 'agent updates',
};
// The same of a service's Overview, which has its settings
const WORDS_OF_OVERVIEW = 'settings title rename remove variables env data folders databases address';

// Whose address differs from its key
const PATH_BY_CATEGORY = {doors: '/networking'};

// What else a category is asked for by: a card that opens a service is an app to who looks for it
const WORDS_BY_CATEGORY = {services: 'apps cards'};

// Hits shown per kind while every kind is shown; picking the kind shows all of them
const HITS_PER_KIND = 6;

const find_palette = {
    template: `
<div class="shade" @click.self="$emit('close')">
    <div class="palette" role="dialog" aria-label="Find">
        <div class="palette-q">
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>
            <input ref="input" v-model="query" placeholder="Find a service, remote, address or page" spellcheck="false" autocomplete="off" @keydown="key">
        </div>
        <div class="palette-kinds">
            <button v-for="chip of chips" :key="chip.value" type="button" class="chip" :class="{on: (chip.value === kind)}" @click="kind_pick(chip.value)">
                {{ chip.label }}
                <span class="muted">{{ chip.count }}</span>
            </button>
        </div>
        <div class="palette-hits" ref="hits">
            <template v-for="section of sections" :key="section.kind">
                <div class="palette-sec">{{ section.title }}</div>
                <button v-for="hit of section.hits" :key="hit.key" type="button" class="palette-hit" :class="{on: (hit.index === at)}" @click="pick(hit)" @mousemove="at = hit.index">
                    <span v-if="(hit.phase !== null)" class="dot" :class="hit.phase"/>
                    <span class="palette-text"><template v-for="(part, i) of hit.parts" :key="i"><mark v-if="part.hit">{{ part.text }}</mark><template v-else>{{ part.text }}</template></template></span>
                    <span class="muted">{{ hit.sub }}</span>
                    <span class="tag">{{ hit.kind }}</span>
                </button>
                <button v-if="(section.more > 0)" type="button" class="link palette-more" @click="kind_pick(section.kind)">{{ section.more }} more</button>
            </template>
            <p v-if="(sections.length === 0)" class="muted">Nothing matches.</p>
        </div>
        <div class="palette-foot muted">
            <span><kbd>↑</kbd> <kbd>↓</kbd> move</span>
            <span><kbd>Enter</kbd> open</span>
            <span><kbd>Tab</kbd> next kind</span>
            <span><kbd>Esc</kbd> close</span>
        </div>
    </div>
</div>
`,
    // remote_tabs, service_tabs: the pages of a machine and of a service, [{key, label}]; a
    // machine's with `online`, whether it has the page linked (true) or not (false) alone
    props: ['state', 'remote_tabs', 'service_tabs'],
    emits: ['close', 'pick'],
    data: function () {
        return {query: '', kind: 'all', at: 0, volumes: [], engines: [], servers: []};
    },
    computed: {
        // Everything that can be found, each with the page it opens
        items: function () {
            const out = [];
            const services = this.state.services;
            const remotes = this.state.remotes;
            const ports = this.state.app_ports || {};
            const tailnet = ((this.state.tailnet === undefined) || (this.state.tailnet === null)) ? null : this.state.tailnet.name;
            for (const remote of remotes) {
                const machine = ((remote.machine === undefined) || (remote.machine === null)) ? null : remote.machine;
                const count = services.filter(v => is_service_of(v, remote)).length;
                const sub = `${remote_state_text(remote).split(' · ')[0]} · ${count} ${(count === 1) ? 'service' : 'services'}`;
                const words = [remote.name, (machine === null) ? '' : machine.hostname, tailnet_name_of(machine)].concat(remote.tags);
                out.push({kind: 'remote', key: `remote ${remote.name}`, text: remote.title || remote.name, sub, words, phase: remote_dot(remote), target: {kind: 'remote', name: remote.name}});
            }
            for (const service of services) {
                const sub = [service.publish.hosts[0] || '', service_state_word(service, remotes)].filter(v => v !== '').join(' · ');
                const words = [service.name, service.type, service.image || ''].concat(service.publish.hosts, service.remotes, service_machine_of(service, remotes));
                out.push({kind: 'service', key: `service ${service.name}`, text: service.title || service.name, sub, words, phase: service_dot(service, remotes), target: {kind: 'service', name: service.name}});
            }
            for (const service of services) {
                for (const host of service.publish.hosts) {
                    out.push({kind: 'address', key: `address ${service.name} ${host}`, text: host, sub: `goes to ${service.title || service.name}`, words: [service.name], phase: null, target: {kind: 'service', name: service.name}});
                }

                // Its own port on serviceman's tailnet name
                const listening = (ports[service.name] === undefined) ? null : ports[service.name];
                if ((tailnet !== null) && (listening !== null)) {
                    out.push({kind: 'address', key: `address tailnet ${service.name}`, text: `${tailnet}:${listening.port}`, sub: `goes to ${service.title || service.name} · on the tailnet`, words: [service.name], phase: null, target: {kind: 'service', name: service.name}});
                }
            }
            for (const remote of remotes) {
                const rule_by_host = (remote.inbound === undefined) ? {} : remote.inbound;
                for (const host of Object.keys(rule_by_host)) {
                    const service = rule_by_host[host].service;
                    out.push({kind: 'address', key: `address ${remote.name} ${host}`, text: host, sub: `goes to ${service} · door of ${remote.title || remote.name}`, words: [service, remote.name], phase: null, target: {kind: 'service', name: service}});
                }
            }

            // A board, and each address it opens on its machines: where it is published is on its
            // own page
            for (const board of this.state.boards) {
                const target = {kind: 'board', name: board.name};
                const machines = board.machines.map(v => remote_title_of(remotes, v));
                const where = (machines.length === 0) ? 'not published yet' : `on ${machines.join(', ')}`;
                const hosts = board.apps.map(v => board_host(board, v));
                out.push({kind: 'board', key: `board ${board.name}`, text: board.name, sub: `${board_host(board, board.name)} · ${where}`, words: ['boards'].concat(board.machines, hosts), phase: null, target});
                for (const name of board.apps) {
                    out.push({kind: 'address', key: `address on ${board.name} ${name}`, text: board_host(board, name), sub: `goes to ${name} · board ${board.name}, ${where}`, words: board.machines, phase: null, target});
                }
            }
            for (const server of this.servers) {
                const engine = this.engines.find(v => (v.value === server.engine));
                const sub = `${(engine === undefined) ? server.engine : engine.label} · ${server.name} on ${remote_title_of(remotes, server.remote)}`;
                for (const database of server.databases) {
                    out.push({kind: 'database', key: `database ${server.name} ${database.name}`, text: database.name, sub, words: ['databases', server.remote], phase: null, target: {kind: 'page', path: path_of(['databases', server.name, database.name])}});
                }
            }
            for (const volume of this.volumes) {
                const users = volume.used_by.map(v => v.service);
                const sub = `on ${remote_title_of(remotes, volume.machine)}${(users.length === 0) ? '' : ` · kept for ${users.join(', ')}`}`;
                const target = (users.length === 0) ? {kind: 'storage', name: ''} : {kind: 'service', name: users[0]};
                out.push({kind: 'folder', key: `folder ${volume.machine} ${volume.name}`, text: volume.name, sub, words: users.concat([volume.machine]), phase: null, target});
            }
            out.push(...this.pages);
            return out;
        },
        // Every page there is: the categories', the forms', then each machine's and each service's
        pages: function () {
            const out = CATEGORIES.map(v => page_item(v.name, v.says, PATH_BY_CATEGORY[v.key] || `/${v.key}`, [WORDS_BY_CATEGORY[v.key] || '']));
            for (const page of PAGES) {
                out.push(page_item(page.name, page.says, page.path, []));
            }
            for (const remote of this.state.remotes) {
                for (const tab of remote_tabs_of(remote, this.remote_tabs)) {
                    out.push(page_item(tab.label, `of ${remote.title || remote.name}`, path_of(['remotes', remote.name].concat(tab_path(tab))), [remote.name, WORDS_BY_TAB[tab.key] || '']));
                }
            }
            for (const service of this.state.services) {
                const tabs = this.service_tabs.filter(v => service_tab_allowed(service, v.key));
                for (const tab of tabs) {
                    out.push(page_item(tab.label, `of ${service.title || service.name}`, path_of(['services', service.name].concat(tab_path(tab))), [service.name, (tab.key === 'overview') ? WORDS_OF_OVERVIEW : (WORDS_BY_TAB[tab.key] || '')]));
                }
            }
            return out;
        },
        // What is looked for: each word typed, an address pasted whole by its host alone
        wanted: function () {
            return words_of(this.query);
        },
        // What has every word, in any order; first what has the address pasted, port and all, then
        // what is named so
        matched: function () {
            const texts = this.wanted.map(v => v.text);
            const whole = this.wanted.map(v => v.whole);
            const ranked = [];
            for (const item of this.items) {
                const said = [item.text, item.sub].concat(item.words).join(' ').toLowerCase();
                if (texts.every(v => said.includes(v))) {
                    const name = item.text.toLowerCase();
                    const rank = (whole.every(v => said.includes(v)) ? 0 : 2) + (texts.every(v => name.includes(v)) ? 0 : 1);
                    ranked.push({item, rank});
                }
            }
            return ranked.sort((a, b) => (a.rank - b.rank)).map(v => v.item);
        },
        // The kinds there are hits of, and the one picked
        chips: function () {
            const out = [{value: 'all', label: 'All', count: this.matched.length}];
            for (const item of KINDS) {
                const count = this.matched.filter(v => (v.kind === item.value)).length;
                if ((count > 0) || (item.value === this.kind)) {
                    out.push({value: item.value, label: item.label, count});
                }
            }
            return out;
        },
        // The hits under their kinds, each numbered in the order the arrows walk them
        sections: function () {
            const out = [];
            let index = 0;
            for (const item of KINDS) {
                if ((this.kind !== 'all') && (this.kind !== item.value)) {
                    continue;
                }
                const found = this.matched.filter(v => (v.kind === item.value));
                const hits = (this.kind === 'all') ? found.slice(0, HITS_PER_KIND) : found;
                if (hits.length === 0) {
                    continue;
                }
                const shown = [];
                for (const hit of hits) {
                    shown.push({key: hit.key, kind: hit.kind, sub: hit.sub, phase: hit.phase, target: hit.target, parts: this.parts_of(hit.text), index});
                    index++;
                }
                out.push({kind: item.value, title: item.title, hits: shown, more: found.length - hits.length});
            }
            return out;
        },
        hits_flat: function () {
            const out = [];
            for (const section of this.sections) {
                for (const hit of section.hits) {
                    out.push(hit);
                }
            }
            return out;
        },
    },
    watch: {
        query: function () {
            this.at = 0;
        },
        kind: function () {
            this.at = 0;
        },
        at: function () {
            const self = this;
            this.$nextTick(function () {
                const on = self.$refs.hits.querySelector('.palette-hit.on');
                if (on !== null) {
                    on.scrollIntoView({block: 'nearest'});
                }
            });
        },
    },
    methods: {
        // The text cut where the words typed are, so they can be marked
        parts_of: function (text) {
            const name = text.toLowerCase();
            const hits = new Array(text.length).fill(false);
            for (const word of this.wanted) {
                const at = name.indexOf(word.text);
                if (at !== -1) {
                    hits.fill(true, at, at + word.text.length);
                }
            }
            const out = [];
            for (let i = 0; i < text.length; i++) {
                if ((i === 0) || (hits[i] !== hits[i - 1])) {
                    out.push({text: '', hit: hits[i]});
                }
                out[out.length - 1].text += text[i];
            }
            return out;
        },
        kind_pick: function (value) {
            this.kind = value;
            this.$refs.input.focus();
        },
        key: function (event) {
            if (event.key === 'Escape') {
                event.preventDefault();
                this.$emit('close');
                return;
            }
            if ((event.key === 'ArrowDown') || (event.key === 'ArrowUp')) {
                event.preventDefault();
                const count = this.hits_flat.length;
                if (count > 0) {
                    this.at = (this.at + ((event.key === 'ArrowDown') ? 1 : count - 1)) % count;
                }
                return;
            }
            if (event.key === 'Tab') {
                event.preventDefault();
                const values = this.chips.map(v => v.value);
                const step = event.shiftKey ? values.length - 1 : 1;
                this.kind = values[(values.indexOf(this.kind) + step) % values.length];
                return;
            }
            if (event.key === 'Enter') {
                event.preventDefault();
                const hit = this.hits_flat[this.at];
                if (hit !== undefined) {
                    this.pick(hit);
                }
            }
        },
        pick: function (hit) {
            this.$emit('pick', hit.target);
        },
        // The databases as serviceman keeps them: no machine is asked
        servers_load: async function () {
            try {
                const loaded = await control_call('/api/v1/databases?live=0', 'GET');
                this.engines = loaded.engines;
                this.servers = loaded.servers;
            }
            catch {
                this.servers = [];
            }
        },
        volumes_load: async function () {
            try {
                this.volumes = (await control_call('/api/v1/volumes', 'GET')).volumes;
            }
            catch {
                this.volumes = [];
            }
        },
    },
    mounted: function () {
        this.$refs.input.focus();
    },
    created: function () {
        this.volumes_load();
        this.servers_load();
    },
};

function page_item(text, sub, path, words)
{
    return {kind: 'page', key: `page ${path}`, text, sub, words, phase: null, target: {kind: 'page', path}};
}

// The Overview of a thing is its page's own address
function tab_path(tab)
{
    return (tab.key === 'overview') ? [] : [tab.key];
}

function path_of(parts)
{
    return `/${parts.map(v => encodeURIComponent(v)).join('/')}`;
}

// The words typed, each {text, whole}: the same twice, but of an address pasted from a browser
// text is its host, whole its port too. http://notes.localhost:3000/today is what answers at
// notes.localhost, wherever the path leads
function words_of(query)
{
    return query.trim().toLowerCase().split(/\s+/).filter(v => v !== '').map(function (word) {
        const found = /^[a-z][a-z0-9+.-]*:\/\/(?:[^/?#@]*@)?([^/?#:]+)(:\d+)?/.exec(word);
        return (found === null) ? {text: word, whole: word} : {text: found[1], whole: `${found[1]}${found[2] || ''}`};
    });
}

export default find_palette;
