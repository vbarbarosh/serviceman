// Words with names among them (token_section_said), each name as code
const token_words = {
    template: `<template v-for="(part, index) of parts" :key="index"><code v-if="(part.name !== undefined)">{{ part.name }}</code><template v-else>{{ part }}</template></template>`,
    props: {
        parts: {type: Array, required: true},
    },
};

export default token_words;
