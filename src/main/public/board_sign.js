// What a press on a board's cell does, drawn: grip, a handle to drag it by; put, a plus; on, the
// tick of one that is on the board already; off, a cross
const board_sign = {
    template: `
<svg v-if="(of === 'grip')" viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true"><circle cx="9" cy="6" r="1.5"/><circle cx="15" cy="6" r="1.5"/><circle cx="9" cy="12" r="1.5"/><circle cx="15" cy="12" r="1.5"/><circle cx="9" cy="18" r="1.5"/><circle cx="15" cy="18" r="1.5"/></svg>
<svg v-else viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path v-if="(of === 'put')" d="M12 5v14M5 12h14"/>
    <path v-else-if="(of === 'on')" d="M5 12l5 5 9-10"/>
    <path v-else-if="(of === 'off')" d="M7 7l10 10M17 7L7 17"/>
</svg>
`,
    props: {
        of: {type: String, required: true},
    },
};

export default board_sign;
