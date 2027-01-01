// Where a forward stands now, as the page says it wherever the forward is shown: on Forwards and
// on the page of the service it is part of. `word` is the word or two on its line, `dot` the
// dot's class, `bad` whether it is in the colour of an error, and `problem` what stands in its
// way in full where the word does not say it all, or null.
//
//     forward  a forward of the status (view_from_forward)
function forward_now_said(forward)
{
    const words = {
        ready: 'active',
        aside: 'disabled',
        old_agent: 'agent too old',
        telling: 'starting',
        from_offline: 'machine offline',
        cannot_listen: 'cannot listen',
        link_down: 'machine offline',
        to_offline: 'machine offline',
    };
    const word = (words[forward.state] === undefined) ? forward.state : words[forward.state];
    const bad = (['ready', 'aside', 'telling'].includes(forward.state) === false);

    // Its word says that a machine is offline, and its row names the two; a forward set aside has
    // nothing in its way
    const said = (forward.problem !== null) && (forward.off === false) && (['from_offline', 'to_offline'].includes(forward.state) === false);
    return {word, dot: dot_of(forward.state), bad, problem: said ? forward.problem : null};
}

function dot_of(state)
{
    if (state === 'ready') {
        return 'running';
    }
    if (state === 'telling') {
        return 'starting';
    }
    return (state === 'aside') ? '' : 'failed';
}

export default forward_now_said;
