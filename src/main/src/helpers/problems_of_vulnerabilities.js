const vulnerabilities_view = require('./vulnerabilities_view');

// How many CVEs a problem names before it counts the rest
const NAMED = 3;

// What a machine's critical CVEs make a problem of, as its last Security look found them: ones
// whose fix is out and not in use, until a look finds them mended; and new ones with no fix
// (found since the problems bar was last closed on this machine), until that bar is closed on
// them. A new one whose fix is out is said once, as the fix. One with no fix that was seen
// already is no problem: the Security page keeps it, orange.
//
//     out   [{key, kind, remote, tab, subject, cause, fix, since, mend}]; mend is 'restart' where a
//           restart of the machine mends it, 'upgrade' where its updates do, null otherwise; tab
//           the one of its page that does
function problems_of_vulnerabilities(app, remote)
{
    const look = app.security.seen.get(remote.name);
    if ((look === undefined) || (look.vulnerabilities === undefined)) {
        return [];
    }
    const view = vulnerabilities_view(app, remote.name, look.vulnerabilities);
    if (view.items === null) {
        return [];
    }
    const title = remote.title || remote.name;
    const out = [];
    const fresh = view.items.filter(v => v.new && (fixable_of(v) === false));
    if (fresh.length > 0) {
        out.push({
            key: `vulnerability_new:${remote.name}`,
            kind: 'vulnerability',
            remote: remote.name,
            subject: (fresh.length === 1) ? `${title}: new critical CVE` : `${title}: ${fresh.length} new critical CVEs`,
            cause: named(fresh),
            fix: '',
            since: Math.max(...fresh.map(v => v.found_at)),
            tab: 'vulnerabilities',
        });
    }
    const fixable = view.items.filter(fixable_of);
    if (fixable.length > 0) {
        const restart_only = fixable.every(v => v.state === 'restart');
        out.push({
            key: `vulnerability_fix:${remote.name}`,
            kind: 'vulnerability',
            remote: remote.name,
            subject: restart_only ? `${title}: restart for a kernel fix` : `${title}: ${(fixable.length === 1) ? 'critical CVE' : `${fixable.length} critical CVEs`}, fix available`,
            cause: named(fixable),
            fix: '',
            since: Math.min(...fixable.map(v => v.fix_at || v.found_at)),
            // What its card's button asks for: a restart into the kernel installed, or the updates
            mend: restart_only ? 'restart' : 'upgrade',
            tab: restart_only ? 'vulnerabilities' : 'configure',
        });
    }
    return out;
}

function fixable_of(item)
{
    return (item.state === 'fix_out') || (item.state === 'restart');
}

// A few of them by name, a line each, what each hits, its score and what mends it:
// CVE-2026-98432 (kernel, 9.2): no fix yet
function named(items)
{
    const said = items.slice(0, NAMED).map(v => `${v.id} (${v.what}${(v.score === null) ? '' : `, ${v.score}`}): ${v.fix}`);
    return said.concat((items.length > NAMED) ? [`+${items.length - NAMED}`] : []).join('\n');
}

module.exports = problems_of_vulnerabilities;
