import apps_page_links from './apps_page_links.js';
import apps_wall from './apps_wall.js';
import control_call from './control_call.js';
import to_clipboard from './to_clipboard.js';
import wall_select from './wall_select.js';
import walls_of from './walls_of.js';

// What holds for every app at once: the page of all of them, to type in a browser here or on a phone
// of the tailnet; one list that puts that page and every app, a new one too, behind a wall
// (apps.auth), its last option opening the Authwall page to make one; and whether each has a port of
// its own on the tailnet. An app is a service that came as files or listens on a socket file
// (service_is_app): a docker image and a program are not among them, and the card says so. It stands
// over the list of services, opened by a button in the page's head.
//
//     state   the status
//
// Emits: close; saved, once something of it was written; walls, a wall is to be made
const apps_every = {
    template: `
<section class="card">
    <div class="card-head">
        <h2>Settings of every app</h2>
        <button type="button" class="link" @click="$emit('close')">Close</button>
    </div>
    <div class="card-body">
        <div v-if="(page_links.length > 0)" class="app-page">
            <b>Every app on one page:</b>
            <span v-for="link of page_links" :key="link.href" class="app-page-link">
                <a :href="link.href" target="_blank" rel="noopener" :title="('Type it in a browser ' + link.where + ': a cell for every app, each opening it')">{{ link.text }}</a>
                <span class="muted">{{ link.where }}</span>
                <button type="button" @click="copy(link.href)">{{ (copied === link.href ? 'Copied' : 'Copy') }}</button>
            </span>
        </div>
        <div class="apps-wall">
            <label class="apps-wall-label" for="apps-wall-pick">This page and every app:</label>
            <wall-select id="apps-wall-pick" :model-value="wall" :walls="walls" none="open: each app as its own page says" label="The wall in front of this page and every app" :disabled="wall_busy" @update:model-value="change_wall_all" @create="$emit('walls')"/>
            <span class="muted">{{ ((wall === '') ? 'an app picks its own wall on its page, at Address' : 'every visitor signs in first, a new app too; a wall an app picks itself stays its own') }}</span>
        </div>
        <p v-if="(wall_error !== '')" class="bad apps-wall-says">{{ wall_error }}</p>
        <div class="apps-wall">
            <label class="apps-wall-label" for="apps-tailnet-pick">{{ (tailnet_name === null ? 'Each app at its own port:' : 'On the tailnet:') }}</label>
            <select id="apps-tailnet-pick" :value="(tailnet_on ? 'on' : 'off')" :disabled="tailnet_busy" aria-label="Whether every app has a port of its own on the tailnet" @change="change_tailnet($event.target.value === 'on')">
                <option value="on">on: each app at a port of its own</option>
                <option value="off">off: by localhost, through a machine's board</option>
            </select>
            <span class="muted">{{ (tailnet_on ? 'every device of the tailnet opens each app by serviceman’s name and its port' : 'no app answers on the tailnet; a machine opens the apps of a board published on it, on Boards') }}</span>
        </div>
        <p v-if="(tailnet_error !== '')" class="bad apps-wall-says">{{ tailnet_error }}</p>
    </div>
</section>
`,
    components: {'wall-select': wall_select},
    props: {
        state: {type: Object, required: true},
    },
    emits: ['close', 'saved', 'walls'],
    data: function () {
        // copied: the text the last Copy put on the clipboard; wall_busy: the list is being saved, and
        // wall_error why its last save was refused; tailnet_busy and tailnet_error the same for the
        // switch under it
        return {copied: null, wall_busy: false, wall_error: '', tailnet_busy: false, tailnet_error: ''};
    },
    computed: {
        // The wall in front of the page of all of them and of every app, '' for none
        wall: function () {
            return apps_wall(this.state);
        },
        walls: function () {
            return walls_of(this.state);
        },
        // Whether each app has a port of its own on the tailnet: off with "apps": {"ports": null}
        tailnet_on: function () {
            return (this.state.apps.ports !== null);
        },
        tailnet_name: function () {
            return ((this.state.tailnet === undefined) || (this.state.tailnet === null)) ? null : this.state.tailnet.name;
        },
        page_links: function () {
            return apps_page_links(this.state);
        },
    },
    methods: {
        copy: async function (text) {
            if (await to_clipboard(text)) {
                this.copied = text;
            }
        },
        // The apps on the tailnet or off it: off, none has a port of its own there, and a machine
        // opens them by localhost through a board published on it
        change_tailnet: async function (on) {
            this.tailnet_busy = true;
            this.tailnet_error = '';
            try {
                await control_call('/api/v1/apps', 'PUT', {tailnet: on});
                this.$emit('saved');
            }
            catch (error) {
                this.tailnet_error = error.message;
            }
            finally {
                this.tailnet_busy = false;
            }
        },
        // The page of apps and every app behind a wall, or each app back to its own pick
        change_wall_all: async function (wall) {
            this.wall_busy = true;
            this.wall_error = '';
            try {
                await control_call('/api/v1/apps', 'PUT', {auth: (wall === '') ? null : wall});
                this.$emit('saved');
            }
            catch (error) {
                this.wall_error = error.message;
            }
            finally {
                this.wall_busy = false;
            }
        },
    },
};

export default apps_every;
