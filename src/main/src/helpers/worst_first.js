// The problems as every page lists them: what does not work now, then what holds nothing back
// yet, then what works and wants mending (a vulnerability, the apps answering http alone); of each
// the oldest first
function worst_first(problems)
{
    return problems.slice().sort((a, b) => (rank_of(a) - rank_of(b)) || (a.since - b.since));
}

function rank_of(problem)
{
    if ((problem.kind === 'vulnerability') || (problem.kind === 'tailnet')) {
        return 2;
    }
    return (problem.level === 'warn') ? 1 : 0;
}

module.exports = worst_first;
