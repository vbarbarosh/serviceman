// A rule deleted a moment ago, with its way back: over the list, and on the page of the port it
// let in
//
//     rule    the rule, as the module's answer names it: {command}
//     busy    the machine works, or is away: Undo waits
//
// Emits: undo, close
const firewall_undo = {
    template: `
<div class="card fw-undo">
    <span class="fw-cut">Deleted <code :title="rule.command">{{ rule.command }}</code></span>
    <button type="button" :disabled="busy" @click="$emit('undo')">Undo</button>
    <button type="button" class="link" aria-label="Close" @click="$emit('close')">×</button>
</div>
`,
    props: {
        rule: {type: Object, required: true},
        busy: {type: Boolean, required: true},
    },
    emits: ['close', 'undo'],
};

export default firewall_undo;
