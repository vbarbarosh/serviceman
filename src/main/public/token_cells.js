import CATEGORIES from './categories.js';
import state_pill from './state_pill.js';
import token_level_of from './token_level_of.js';
import token_machines_said from './token_machines_said.js';
import token_section_said from './token_section_said.js';
import token_sections from './token_sections.js';
import token_words from './token_words.js';

// The sign of each section
const SECTION_ICONS = {
    machines: icon_of('remotes'),
    files: '<path d="M3 7a1 1 0 0 1 1-1h5l2 2h9a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z"/>',
    terminals: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 9l3 3-3 3M13 15h4"/>',
    apps: icon_of('services'),
    forwards: icon_of('forwards'),
};

// What a token may do, on its own page: a cell for each section, side by side, with its sign, its
// level and the sentence of it (token_section_said); under Machines the ones it reaches. A section it
// has no rights in is there too, faint, so each stands in one place on every token's page.
const token_cells = {
    template: `
<dl class="card tk-cells">
    <div v-for="cell of cells" :key="cell.value" :class="{none: (cell.level === 'none')}">
        <dt><span class="dt-name-tile" aria-hidden="true"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" v-html="cell.icon"/></span><b>{{ cell.label }}</b><state-pill :tone="cell.tone" :text="cell.level_said"/></dt>
        <dd v-if="(cell.machines !== '')">{{ cell.machines }}</dd>
        <dd v-if="(cell.said.length > 0)" class="muted"><token-words :parts="cell.said"/></dd>
    </div>
</dl>
`,
    components: {'state-pill': state_pill, 'token-words': token_words},
    props: {
        token: {type: Object, required: true},
    },
    computed: {
        // The sentence of none is for whoever gives the rights: here the word says it
        cells: function () {
            return token_sections.map(function (section) {
                const level = token_level_of(section, this.token);
                const found = section.levels.find(v => (v.value === level));
                return {
                    value: section.value,
                    label: section.label,
                    icon: SECTION_ICONS[section.value],
                    level,
                    level_said: (found === undefined) ? 'Some' : found.label,
                    tone: (level === 'none') ? 'idle' : 'acc',
                    machines: (section.value === 'machines') ? token_machines_said(this.token) : '',
                    said: (level === 'none') ? [] : token_section_said(section, this.token),
                };
            }, this);
        },
    },
};

function icon_of(key)
{
    return CATEGORIES.find(v => v.key === key).icon;
}

export default token_cells;
