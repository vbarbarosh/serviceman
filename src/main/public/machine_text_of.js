// The Hardware card as text, to paste into a chat or a bug report: every block and every fact of it,
// those folded on the page too
//
//     machine_text_of('laptop', new Date(), [{title: 'System', facts: [{label: 'Kernel', value: 'linux', more: ['x64']}]}])
//
//     # laptop, 2027-01-01 17:40
//
//     ## System
//     - Kernel: linux · x64
function machine_text_of(name, at, blocks)
{
    const day = [at.getFullYear(), at.getMonth() + 1, at.getDate()].map(two_digits).join('-');
    const clock = [at.getHours(), at.getMinutes()].map(two_digits).join(':');
    const parts = blocks.map(v => [`## ${v.title}`].concat(v.facts.map(fact_line)).join('\n'));
    return `${[`# ${name}, ${day} ${clock}`].concat(parts).join('\n\n')}\n`;
}

function fact_line(fact)
{
    return `- ${fact.label}: ${[fact.value].concat(fact.more).join(' · ')}`;
}

function two_digits(number)
{
    return String(number).padStart(2, '0');
}

export default machine_text_of;
