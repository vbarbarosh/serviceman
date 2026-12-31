// A field that differs, by its label, was → now, for the bar that saves what is changed: a list of one, or of none
function pair_changed(label, was, now)
{
    return (was === now) ? [] : [`${label} ${none_said(was)} → ${none_said(now)}`];
}

function none_said(value)
{
    return (value === '') ? 'none' : value;
}

export default pair_changed;
