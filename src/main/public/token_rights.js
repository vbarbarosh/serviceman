import token_level_of from './token_level_of.js';
import token_sections from './token_sections.js';

// What each right lets a token do, in a few words, never more or less than it gives (control_route_right)
const RIGHTS_SAID = {
    status: 'machines, services, read-only',
    metrics: 'charts, uptime, read-only',
    processes: 'read-only',
    ports: 'listening ports, read-only',
    disks: 'disk and folder sizes, read-only',
    packages: 'installed, updates, read-only',
    containers: 'read-only',
    vulnerabilities: 'critical CVEs, read-only',
    files_read: 'its folders, read-only',
    files: 'its folders, read-write',
    terminals_fenced: 'own sandboxed terminals',
    terminals: 'all terminals, any command',
    apps_read: 'names, addresses, read-only',
    apps: 'pages, sockets, read-write',
    app_folders: 'app folders in containers, read-write, KVM and GPU allowed',
    versions: 'deploy to app folders',
    forwards_read: 'read-only',
    forwards: 'between its machines, read-write',
};

// A token's rights one by one, closed at the end of its form: for a script, which goes by their names, and for
// less than a level gives (token_sections). What two of them ask more stands under them: whether the token is
// kept to the apps it makes, and which app folders its new versions are of.
//
// v-model: rights; apps_own; services_every and services_chosen, every app folder or those ticked; open
//
//     services    the names of the app folders there are
//     wanting     what is to be put right in which app folders they are, or ''
const token_rights = {
    template: `
<details class="card tk-rights" :open="open">
    <summary @click.prevent="$emit('update:open', (open === false))"><svg class="fold-mark" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg><b>Custom rights</b></summary>
    <div v-for="section of (open ? sections : [])" :key="section.value" class="tk-checks" role="group" :aria-label="section.label">
        <h4>{{ section.label }}</h4>
        <template v-for="right of section.rights" :key="right">
            <label class="check"><input type="checkbox" :checked="is_held(section, right)" :disabled="is_under(section, right, rights)" @change="change_right(right)"> <span><b>{{ right }}</b> {{ said_of(right) }}<template v-if="is_under(section, right, rights)"> (in {{ holder_of(section, right) }})</template></span></label>
            <label v-if="((right === 'app_folders') && makes_apps)" class="check tk-under"><input type="checkbox" :checked="apps_own" @change="$emit('update:apps_own', (apps_own === false))"> <b>own apps only</b></label>
            <template v-if="((right === 'versions') && rights.includes('versions'))">
                <label class="check tk-under"><input type="checkbox" :class="{wrong: (wanting !== '')}" :checked="services_every" @change="$emit('update:services_every', (services_every === false))"> <span><b>all app folders</b> new ones too</span></label>
                <label v-for="name of services" :key="name" class="check tk-under" :class="{off: services_every}"><input type="checkbox" :checked="services_chosen.includes(name)" :disabled="services_every" @change="change_service(name)"> {{ name }}</label>
                <span v-if="(services.length === 0)" class="muted tk-under">none</span>
                <p v-if="(wanting !== '')" class="bad tk-under">{{ wanting }}</p>
            </template>
        </template>
    </div>
</details>
`,
    props: {
        rights: {type: Array, required: true},
        apps_own: {type: Boolean, required: true},
        services: {type: Array, required: true},
        services_every: {type: Boolean, required: true},
        services_chosen: {type: Array, required: true},
        open: {type: Boolean, required: true},
        wanting: {type: String, default: ''},
    },
    emits: ['update:rights', 'update:apps_own', 'update:services_every', 'update:services_chosen', 'update:open'],
    data: function () {
        return {sections: token_sections};
    },
    computed: {
        makes_apps: function () {
            return this.rights.includes('apps') || this.rights.includes('app_folders');
        },
    },
    methods: {
        // A right ticked by the one it is under, which holds it too: files_read by files
        is_under: token_level_of.is_under,
        is_held: function (section, right) {
            return this.rights.includes(right) || this.is_under(section, right, this.rights);
        },
        holder_of: function (section, right) {
            return section.under[right].find(v => this.rights.includes(v));
        },
        said_of: function (right) {
            return (RIGHTS_SAID[right] === undefined) ? '' : RIGHTS_SAID[right];
        },
        change_right: function (right) {
            this.$emit('update:rights', this.rights.includes(right) ? this.rights.filter(v => (v !== right)) : this.rights.concat([right]));
        },
        change_service: function (name) {
            this.$emit('update:services_chosen', this.services_chosen.includes(name) ? this.services_chosen.filter(v => (v !== name)) : this.services_chosen.concat([name]));
        },
    },
};

export default token_rights;
