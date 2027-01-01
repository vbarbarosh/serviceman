const updates_check = require('./updates_check');

// Ports nobody means to leave open to the internet: databases, caches, queues and the like,
// each with what usually listens there. Open, they are to be mended.
const RISKY = {
    1433: 'SQL Server', 2181: 'ZooKeeper', 2375: 'Docker API', 2376: 'Docker API', 2379: 'etcd',
    3306: 'MySQL', 5432: 'PostgreSQL', 5601: 'Kibana', 5672: 'RabbitMQ', 5900: 'VNC', 5984: 'CouchDB',
    6379: 'Redis', 7474: 'Neo4j', 8086: 'InfluxDB', 8500: 'Consul', 9042: 'Cassandra', 9092: 'Kafka',
    9200: 'Elasticsearch', 10250: 'kubelet', 11211: 'memcached', 15672: 'RabbitMQ UI', 27017: 'MongoDB',
};
// Ports a server is open on by design: the web, and the tunnels and VPNs machines reach each
// other by. ssh is the SSH check's to judge.
const MEANT = ['tcp/80', 'tcp/443', 'udp/443', 'udp/41641', 'udp/51820', 'udp/3478'];
// How many of a machine's CVEs its check names; the tab has the rest
const LINES_SHOWN = 6;
// How long before its end a release is said to be ending
const ENDING_MS = 183*24*3600*1000;
// What turning passwords off is, whoever does it: the file sshd reads before its others
const NO_PASSWORDS_FILE = '/etc/ssh/sshd_config.d/00-no-passwords.conf';
// What lets apt install security updates by itself
const AUTO_UPDATES_HOW = 'APT::Periodic::Unattended-Upgrade "1" in /etc/apt/apt.conf.d/20auto-upgrades';
// What an answer to a knock is called
const KNOCK_SAID = {answered: 'open', refused: 'refused', silent: 'no response', unreachable: 'unreachable'};

// What the Security page says of one machine, a check a column: what is open to the internet,
// the firewall, ssh, updates, automatic updates, the release and the critical CVEs that hit it. Each is ok, warn (look at it),
// bad (mend it) or none (nothing to say, and why), with a line of detail and the tab of the
// machine's page that mends it.
//
//     seen      security_of_remote's answer
//     updates   the machine's updates, as its agent counts them, or null
//     now       ms, for the release's end
//     cves      its critical CVEs as the pages show them (vulnerabilities_view), or undefined
//     out       [{key, label, state, text, detail, tab}]
function security_checks(seen, updates, now, cves)
{
    return [
        open_check(seen),
        firewall_check(seen),
        ssh_check(seen),
        updates_of(updates, now),
        auto_check(seen),
        system_check(seen, now),
        vulnerabilities_check(cves),
    ];
}

// The ports the internet gets to: one that answered the knock from outside, or, where nobody
// knocked, one whose address the internet reaches and that nothing keeps out now
function open_check(seen)
{
    if (seen.errors.ports !== null) {
        return check('open', 'Open ports', 'none', 'unknown', seen.errors.ports, null);
    }
    const open = seen.rows.filter(row_open);
    const risky = open.filter(v => RISKY[v.port] !== undefined);
    const other = open.filter(v => (RISKY[v.port] === undefined) && (MEANT.includes(`${v.proto}/${v.port}`) === false) && (ssh_port(seen, v) === false));
    const lines = open.map(port_line);
    const kept = seen.rows.filter(v => (v.knock === 'silent') || (v.knock === 'refused')).filter(v => (v.reach.exposure === 'open') && (row_open_inside(v)));
    for (const row of kept) {
        lines.push(`${row.port}/${row.proto}: ${KNOCK_SAID[row.knock]} from outside`);
    }
    lines.push(knocked_line(seen));
    const detail = lines.join('\n');
    const tab = open.some(v => v.docker !== null) ? 'docker' : 'firewall';
    if (risky.length > 0) {
        return check('open', 'Open ports', 'bad', ports_text(risky.concat(other)), detail, tab);
    }
    if (other.length > 0) {
        return check('open', 'Open ports', 'warn', ports_text(other), detail, tab);
    }
    return check('open', 'Open ports', 'ok', (open.length === 0) ? 'none' : ports_text(open), detail, (open.length === 0) ? null : 'firewall');
}

// Open from here: it answered the knock; or, unknocked, the internet reaches its address and
// nothing keeps it out now (no ufw, ufw off, a rule or Docker letting it in)
function row_open(row)
{
    if (row.knock === 'answered') {
        return true;
    }
    if ((row.knock === 'silent') || (row.knock === 'refused')) {
        return false;
    }
    return (row.reach.exposure === 'open') && row_open_inside(row);
}

function row_open_inside(row)
{
    return (row.verdict.kind === 'open') || (row.verdict.kind === 'unknown') || ((row.verdict.kind === 'closed') && (row.verdict.now === false));
}

// sshd's own port: the SSH check says whether it is safe
function ssh_port(seen, row)
{
    const ssh = (seen.facts === null) ? null : seen.facts.ssh;
    if ((row.proto !== 'tcp') || (ssh === null) || (ssh === undefined)) {
        return (row.proto === 'tcp') && (row.port === 22);
    }
    return Array.isArray(ssh.ports) && (ssh.ports.length > 0) ? ssh.ports.includes(row.port) : (row.port === 22);
}

// An open port, a line: what usually listens there, who holds it, and whether it was tried from
// outside. 5432/tcp: PostgreSQL, Docker db (postgres:16), open from outside
function port_line(row)
{
    const items = (RISKY[row.port] === undefined) ? [] : [RISKY[row.port]];
    if (row.docker !== null) {
        items.push(`Docker${(row.docker.name === null) ? '' : ` ${row.docker.name}`}${(row.docker.image === null) ? '' : ` (${row.docker.image})`}`);
    }
    else if (row.held !== '') {
        items.push(row.held);
    }
    items.push((row.knock === 'answered') ? 'open from outside' : `${row.verdict.text || 'not blocked'}, not tested`);
    return `${row.port}/${row.proto}: ${items.join(', ')}`;
}

function knocked_line(seen)
{
    const knocked = seen.knocked;
    if (knocked.skipped !== null) {
        return `Not tested from outside: ${knocked.skipped}`;
    }
    const counts = {};
    for (const row of seen.rows) {
        if (row.knock !== null) {
            counts[row.knock] = (counts[row.knock] || 0) + 1;
        }
    }
    const said = Object.keys(counts).map(v => `${counts[v]} ${KNOCK_SAID[v]}`).join(', ');
    return [`Tested from outside: ${(said === '') ? 'no ports' : said}`].concat(knocked.addresses.map(v => `Address: ${v}`)).join('\n');
}

// A few ports by number, the rest counted; each has a line of its own in the detail
function ports_text(rows)
{
    const shown = rows.slice(0, 3).map(v => v.port).join(', ');
    return (rows.length > 3) ? `${shown} +${rows.length - 3}` : shown;
}

function firewall_check(seen)
{
    const firewall = seen.firewall;
    if (seen.errors.firewall !== null) {
        return check('firewall', 'Firewall', 'none', 'unknown', seen.errors.firewall, 'firewall');
    }
    if (firewall.installed === false) {
        return check('firewall', 'Firewall', 'none', 'no ufw', null, 'firewall');
    }
    if (firewall.active === false) {
        return check('firewall', 'Firewall', 'warn', 'off', 'No listening port is blocked', 'firewall');
    }
    const count = firewall.rules.length;
    return check('firewall', 'Firewall', 'ok', 'on', `Rules: ${count}\nIncoming by default: ${(firewall.defaults === null) ? 'deny' : (firewall.defaults.incoming || 'deny')}`, 'firewall');
}

// Passwords sshd takes, and root signing in, as sshd itself says them where the root half could
// ask it, else as its files say; the sign-ins that failed in the last day beside them, and, where
// it takes passwords, who signed in over 30 days and how. Its root half turns passwords off with
// a click, and on again where that click's file is what turned them off.
function ssh_check(seen)
{
    if (seen.facts === null) {
        return check('ssh', 'SSH', 'none', 'unknown', seen.errors.facts, null);
    }
    const ssh = seen.facts.ssh;
    if (is_part(ssh) === false) {
        return check('ssh', 'SSH', 'none', 'unknown', unread_line('ssh'), null);
    }
    if (ssh.installed === false) {
        return check('ssh', 'SSH', 'ok', 'no sshd', null, null);
    }
    const tried = failures_line(seen.facts.failures);
    if (ssh.read === null) {
        return check('ssh', 'SSH', 'none', seen.facts.root ? 'unknown' : 'root agent required', [`Failed to read sshd settings: ${ssh.error}`, tried].filter(v => v !== null).join('\n'), null);
    }
    const how = `Read from: ${(ssh.read === 'sshd -T') ? 'sshd -T' : 'config files'}`;
    const kbd = (ssh.kbd_interactive === true) && (ssh.use_pam === true);
    const able = mend_able(seen);
    if ((ssh.password === true) || kbd) {
        const setting = (ssh.password === true) ? 'PasswordAuthentication yes' : 'KbdInteractiveAuthentication yes with UsePAM yes';
        const lines = [setting, how, tried, sign_ins_line(seen.facts.sign_ins), able, `Fix: PasswordAuthentication no, KbdInteractiveAuthentication no in ${NO_PASSWORDS_FILE}`];
        const mend = (able === null) ? {key: 'ssh_passwords_off', label: 'Disable passwords', confirm: shut_out_said(seen.facts.sign_ins)} : null;
        return check('ssh', 'SSH', 'bad', 'passwords on', lines.filter(v => v !== null).join('\n'), (mend === null) ? 'shell' : null, mend);
    }
    // Keys only is the answer's word that passwords are off, never its silence
    if (ssh.password !== false) {
        return check('ssh', 'SSH', 'none', 'unknown', unread_line('ssh'), null);
    }
    const root = (ssh.root_login === 'yes') ? 'Root login: key only' : ((ssh.root_login === 'no') ? 'Root login: off' : null);
    const own = (seen.facts.own_file === true) ? `Set by: ${NO_PASSWORDS_FILE}` : null;
    const mend = ((own !== null) && (able === null)) ? {key: 'ssh_passwords_on', label: 'Allow passwords', confirm: 'Anyone can try passwords again'} : null;
    return check('ssh', 'SSH', 'ok', 'keys only', [how, root, tried, own].filter(v => v !== null).join('\n'), null, mend);
}

// Why a click cannot mend this machine, or null where it can: its root half does it
function mend_able(seen)
{
    if (seen.can_mend !== true) {
        return 'Agent too old';
    }
    if (seen.facts.root !== true) {
        return 'No root agent';
    }
    return null;
}

// Who signed in over the last days and how: by key, by password, or both; a line each
function sign_ins_line(sign_ins)
{
    if ((sign_ins === null) || (sign_ins === undefined)) {
        return null;
    }
    if (sign_ins.error !== undefined) {
        return `Sign-ins: ${sign_ins.error}`;
    }
    if (Array.isArray(sign_ins.users) === false) {
        return `Sign-ins: ${unread_line('sign_ins')}`;
    }
    if (sign_ins.users.length === 0) {
        return `Sign-ins, ${sign_ins.days} days: none`;
    }
    const users = sign_ins.users.map(function (v) {
        const ways = [(v.key > 0) ? `${v.key} by key` : null, (v.password > 0) ? `${v.password} by password` : null, (v.other > 0) ? `${v.other} other` : null].filter(vv => vv !== null);
        return `Sign-ins, ${sign_ins.days} days: ${v.user}, ${ways.join(', ')}`;
    });
    return users.concat((sign_ins.more > 0) ? [`+${sign_ins.more}`] : []).join('\n');
}

// Asked before a click turns passwords off where someone came in by password and never by key:
// ssh shuts them out; the machine's Shell, over the agent's link, does not
function shut_out_said(sign_ins)
{
    if ((sign_ins === null) || (sign_ins === undefined) || (Array.isArray(sign_ins.users) === false)) {
        return null;
    }
    const shut = sign_ins.users.filter(v => (v.password > 0) && (v.key === 0)).map(v => v.user);
    if (shut.length === 0) {
        return null;
    }
    return `Locks out of ssh: ${shut.join(', ')}. No key used in ${sign_ins.days} days`;
}

function failures_line(failures)
{
    if ((failures === null) || (failures === undefined)) {
        return null;
    }
    if (failures.error !== undefined) {
        return `Failed sign-ins: ${failures.error}`;
    }
    if ((typeof failures.count !== 'number') || (typeof failures.addresses !== 'number') || (Array.isArray(failures.top) === false)) {
        return `Failed sign-ins: ${unread_line('failures')}`;
    }
    if (failures.count === 0) {
        return `Failed sign-ins, ${failures.hours} h: none`;
    }
    const lines = [`Failed sign-ins, ${failures.hours} h: ${failures.count.toLocaleString('en-US')} from ${failures.addresses.toLocaleString('en-US')} ${(failures.addresses === 1) ? 'address' : 'addresses'}`];
    if (failures.top.length > 0) {
        lines.push(`Most from: ${failures.top[0].address} (${failures.top[0].count.toLocaleString('en-US')})`);
    }
    return lines.join('\n');
}

function updates_of(updates, now)
{
    const said = updates_check(updates, now);
    if (said === null) {
        return check('updates', 'Updates', 'none', 'unknown', null, null);
    }
    return Object.assign(said, {tab: ((said.state === 'warn') && (said.text !== 'restart required')) ? 'configure' : null, mend: null});
}

// Whether apt installs security updates by itself; its root half turns it on with a click
function auto_check(seen)
{
    if (seen.facts === null) {
        return check('auto', 'Auto updates', 'none', 'unknown', seen.errors.facts, null);
    }
    const auto = seen.facts.auto_updates;
    if (auto === null) {
        return check('auto', 'Auto updates', 'none', 'no apt', null, null);
    }
    // On is the answer's word, never its silence
    if ((is_part(auto) === false) || (typeof auto.on !== 'boolean')) {
        return check('auto', 'Auto updates', 'none', 'unknown', unread_line('auto_updates'), null);
    }
    const able = mend_able(seen);
    const mend = (able === null) ? {key: 'auto_updates_on', label: 'Enable', confirm: null} : null;
    if (auto.installed === false) {
        return check('auto', 'Auto updates', 'warn', 'not installed', [able, (able === null) ? `Fix: unattended-upgrades, ${AUTO_UPDATES_HOW}` : 'Fix: sudo apt install unattended-upgrades'].filter(v => v !== null).join('\n'), (mend === null) ? 'shell' : null, mend);
    }
    if (auto.on === false) {
        return check('auto', 'Auto updates', 'warn', 'off', [`APT::Periodic::Unattended-Upgrade: ${(auto.setting === null) ? 'not set' : `"${auto.setting}"`}`, able, (able === null) ? `Fix: ${AUTO_UPDATES_HOW}` : 'Fix: sudo dpkg-reconfigure -plow unattended-upgrades'].filter(v => v !== null).join('\n'), (mend === null) ? 'shell' : null, mend);
    }
    return check('auto', 'Auto updates', 'ok', 'on', null, null);
}

// The release and the day its standard support ends, as the machine's own distro-info says
function system_check(seen, now)
{
    if (seen.facts === null) {
        return check('system', 'Release', 'none', 'unknown', seen.errors.facts, null);
    }
    const os = seen.facts.os;
    if (os === null) {
        return check('system', 'Release', 'none', 'unknown', 'No /etc/os-release', null);
    }
    if (is_part(os) === false) {
        return check('system', 'Release', 'none', 'unknown', unread_line('os'), null);
    }
    const version = os.version || os.id || 'unknown';
    if (os.eol === null) {
        return check('system', 'Release', 'none', version, `${os.name}\nSupport end: unknown`, null);
    }
    const ends = Date.parse(`${os.eol}T00:00:00Z`);
    // Supported is said up to a day the answer names, never where it names none
    if (Number.isNaN(ends)) {
        return check('system', 'Release', 'none', 'unknown', unread_line('os'), null);
    }
    const extended = (os.eol_extended === null) ? '' : `\nExtended support (${(os.id === 'ubuntu') ? 'Ubuntu Pro' : 'LTS'}): until ${os.eol_extended}`;
    if (ends <= now) {
        return check('system', 'Release', 'bad', `${version}, unsupported`, `${os.name}\nSupport ended: ${os.eol}${extended}`, null);
    }
    if (ends - now < ENDING_MS) {
        const month = new Date(ends).toLocaleString('en-US', {month: 'short', year: 'numeric', timeZone: 'UTC'});
        return check('system', 'Release', 'warn', `${version}, ends ${month}`, `${os.name}\nSupport ends: ${os.eol}${extended}`, null);
    }
    return check('system', 'Release', 'ok', version, `${os.name}\nSupport ends: ${os.eol}`, null);
}

// The critical CVEs that hit it, as Ubuntu's list says them: red where a fix is out and not in
// use yet (install the updates, or restart into the fixed kernel), orange where Ubuntu has no
// fix out yet, or only Ubuntu Pro has one; how many are new, found since the problems bar was
// last closed on this machine. The tab lists them all.
function vulnerabilities_check(cves)
{
    if ((cves === undefined) || (cves.items === null)) {
        const reason = (cves === undefined) ? 'pending' : cves.reason;
        return check('vulnerabilities', 'Vulnerabilities', 'none', /^Ubuntu only/.test(reason || '') ? 'Ubuntu only' : 'unknown', reason, null);
    }
    const counts = cves.counts;
    const items = cves.items;
    const lines = items.slice(0, LINES_SHOWN).map(v => `${v.id} (${v.what}${(v.score === null) ? '' : `, ${v.score}`}${v.new ? ', new' : ''}): ${v.fix}`);
    if (items.length > LINES_SHOWN) {
        lines.push(`+${items.length - LINES_SHOWN}`);
    }
    lines.push(list_line(cves));
    const added = (counts.new > 0) ? `, ${counts.new} new` : '';
    const detail = lines.join('\n');
    if (counts.fix_out > 0) {
        // Fixes in one place are named by it: two CVEs of php8.3 are one upgrade
        const whats = Array.from(new Set(items.filter(v => v.state === 'fix_out').map(v => v.what)));
        return check('vulnerabilities', 'Vulnerabilities', 'bad', `${(whats.length === 1) ? `fix available: ${whats[0]}` : `${counts.fix_out} fixes available`}${added}`, detail, 'vulnerabilities');
    }
    if (counts.restart > 0) {
        return check('vulnerabilities', 'Vulnerabilities', 'bad', `restart required: kernel${added}`, detail, 'vulnerabilities');
    }
    if (items.length > 0) {
        return check('vulnerabilities', 'Vulnerabilities', 'warn', `${items.length}, no fix yet${added}`, detail, 'vulnerabilities');
    }
    return check('vulnerabilities', 'Vulnerabilities', 'ok', 'none', list_line(cves), null);
}

// Which of Ubuntu's lists it was held against, how old that list is, and the kernel that runs
function list_line(cves)
{
    const list = cves.list;
    const written = ((list === null) || (list.generated === null)) ? '' : `, ${list.generated.replace('T', ' ').slice(0, 16)} UTC`;
    const lines = [`Ubuntu CVE list: ${cves.codename}${written}`, `Kernel: ${cves.kernel}`];
    if ((list !== null) && (list.error !== null)) {
        lines.push(`List update failed: ${list.error}`);
    }
    return lines.join('\n');
}

// Whether a part of a machine's answer is an object to read. An agent of another version's
// shape, or one gone hostile, may leave a part out, or put a number, a text or a list in its
// place: such a part is not read, as one that could not be asked is not, and never thrown on.
function is_part(value)
{
    return (typeof value === 'object') && (value !== null) && (Array.isArray(value) === false);
}

// Why a part like that is not read, as the detail of its check
function unread_line(part)
{
    return `Bad agent response: no ${part}`;
}

// mend: what a click mends here, {key, label, confirm}, or null; tab: the tab of the
// machine's page that mends it by hand, where a click cannot
function check(key, label, state, text, detail, tab, mend)
{
    return {key, label, state, text, detail: (detail === undefined) ? null : detail, tab, mend: (mend === undefined) ? null : mend};
}

module.exports = security_checks;
