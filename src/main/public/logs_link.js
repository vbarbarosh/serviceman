// The lines of one machine or one service in Logline, the last 24 hours, as a tag; a url of null,
// where Logline's viewer is not set, shows nothing
const logs_link = {
    template: '<a v-if="(url !== null)" class="tag" :href="url" target="_blank" rel="noopener" title="Last 24 h in Logline" @click.stop>logs ↗</a>',
    props: ['url'],
};

export default logs_link;
