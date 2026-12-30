import storage_get from './storage_get.js';
import storage_set from './storage_set.js';
import {reactive} from 'vue';

const KEPT_AS = 'serviceman.dot_files';

// Whether the names that start with a dot are shown: one choice for every list of files and every
// field a folder is picked in, on every machine, kept in this browser until it is changed
const dot_files = reactive({
    shown: (storage_get(KEPT_AS) === 'true'),
    set: function (shown) {
        dot_files.shown = shown;
        storage_set(KEPT_AS, String(shown));
    },
});

export default dot_files;
