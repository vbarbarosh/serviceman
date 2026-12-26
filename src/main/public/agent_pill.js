import state_pill from './state_pill.js';

// Whether a machine runs the agent this host serves, as a pill: current is true or false, or
// null where it cannot be told, which shows nothing (agent_current)
const agent_pill = {
    template: `<state-pill v-if="(current !== null)" :tone="(current ? 'run' : 'busy')" :text="(current ? 'agent up to date' : 'agent outdated')" :title="title"/>`,
    components: {'state-pill': state_pill},
    props: ['current'],
    computed: {
        title: function () {
            return this.current ? 'It runs the agent this host serves' : 'It runs an older agent than this host serves; Configure updates it';
        },
    },
};

export default agent_pill;
