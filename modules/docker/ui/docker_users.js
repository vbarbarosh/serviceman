// The containers that use an image, a volume or a network: their names in a row, cut to its
// room; on the thing's own page each is a way to the container's
//
//     names    the containers' names
//     none     what is said when there are none
//     whole    true on the thing's page
//
// Emits: open(name)
const docker_users = {
    template: `
<span v-if="(names.length === 0)" class="muted">{{ none }}</span>
<span v-else-if="whole" class="dk-links"><button v-for="name of names" :key="name" type="button" class="link" @click="$emit('open', name)">{{ name }}</button></span>
<span v-else class="dk-cut" :title="names.join(', ')">{{ names.join(', ') }}</span>
`,
    props: {
        names: {type: Array, required: true},
        none: {type: String, default: 'unused'},
        whole: {type: Boolean, default: false},
    },
    emits: ['open'],
};

export default docker_users;
