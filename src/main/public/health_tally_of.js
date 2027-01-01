import plural from './plural.js';

// Health's word beside its name: the problems of the top bar, else how many things there do not
// work, else how many want a look, else that all is well. A disk with no room left is red on
// Health and no problem of the bar's, so what is red there is counted before what is orange.
//
//     problems   the status's problems
//     health     the status's health; null or undefined from a serviceman that keeps none
function health_tally_of(problems, health)
{
    if (problems.length > 0) {
        return {state: 'bad', text: plural(problems.length, '# problem', '# problems'), title: problems.map(v => v.subject).join('\n')};
    }
    const counts = ((health === null) || (health === undefined)) ? {bad: 0, warn: 0, none: 0, ok: 0} : health.counts;
    if (counts.bad > 0) {
        return {state: 'bad', text: `${counts.bad} failed`, title: `${counts.bad} of ${counts.bad + counts.warn + counts.none + counts.ok} failed`};
    }
    if (counts.warn > 0) {
        return {state: 'warn', text: plural(counts.warn, '# warning', '# warnings'), title: ''};
    }
    if (counts.ok === 0) {
        return {state: 'muted', text: '', title: 'Nothing to check'};
    }
    return {state: 'muted', text: 'OK', title: ''};
}

export default health_tally_of;
