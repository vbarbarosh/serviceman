// The forwards a token's change, or its end, set aside, said after what was done; '' for none
function tokens_aside_said(loaded)
{
    const aside = Array.isArray(loaded.forwards_set_aside) ? loaded.forwards_set_aside : [];
    if (aside.length === 0) {
        return '';
    }
    return `; set aside, as it may no longer hold ${(aside.length === 1) ? 'it' : 'them'}: ${aside.join(', ')}`;
}

export default tokens_aside_said;
