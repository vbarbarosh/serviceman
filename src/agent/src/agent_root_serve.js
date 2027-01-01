const agent_apt = require('./agent_apt');
const agent_apt_lists_at = require('./agent_apt_lists_at');
const agent_built = require('./agent_built');
const agent_device_open = require('./agent_device_open');
const agent_disk_files = require('./agent_disk_files');
const agent_disk_usage = require('./agent_disk_usage');
const agent_machine_restart = require('./agent_machine_restart');
const agent_mounts = require('./agent_mounts');
const agent_port_list = require('./agent_port_list');
const agent_root_refresh = require('./agent_root_refresh');
const agent_root_socket = require('./agent_root_socket');
const agent_say = require('./agent_say');
const agent_security_mend = require('./agent_security_mend');
const agent_security_sshd = require('./agent_security_sshd');
const agent_shared = require('./agent_shared');
const agent_ufw = require('./agent_ufw');
const agent_volume = require('./agent_volume');
const child_process = require('child_process');
const fs = require('fs');
const log_uid = require('../../helpers/log_uid');
const net = require('net');

const SOCKET_MODE = 0o600;
// How often the root half looks over its shared folders: what should be mounted and is not,
// after a reboot or a home that was away, is mounted again
const SHARED_KEEP_MS = 60000;
const SHARED_FIRST_MS = 5000;
// apt's package lists are fetched again once they are older than this, and after a fetch that
// failed, no sooner than an hour on; looked at every ten minutes, the first a few minutes after
// the start, out of the way of a machine that has just booted
const LISTS_MAX_AGE_MS = 6*3600*1000;
const LISTS_RETRY_MS = 3600*1000;
const LISTS_EVERY_MS = 10*60*1000;
const LISTS_FIRST_MS = 3*60*1000;
const APT_GET = ['/usr/bin/apt-get', '/bin/apt-get'];
// The system's own folders, looked in first for every command this half runs by name (id,
// getent, cryptsetup, mount, docker): a program anywhere else on the PATH it was started with,
// /usr/local/sbin first of all, never stands in for one the system has. That PATH stays, after
// these, for a docker that is installed elsewhere.
const PATH_SYSTEM = '/usr/sbin:/usr/bin:/sbin:/bin';

// The root half of one machine. It dials nowhere and listens on nothing but a file: no port,
// no link, no way in from another machine at all. What may reach it is whatever may open that
// file, which is the agent running in the person's own session — and that is the whole of the
// permission. Being root is what it is for: nothing here runs sudo, and no line in sudoers
// says which commands are allowed, because the answer is "the ones written below".
function agent_root_serve(options)
{
    process.env.PATH = [PATH_SYSTEM].concat((process.env.PATH === undefined) ? [] : [process.env.PATH]).join(':');
    const path = agent_root_socket(options);
    const boot = log_uid();
    const state = {};
    agent_say(boot, 'group_spawn', undefined);
    stale_remove(path);
    const server = net.createServer(function (socket) {
        job_read(state, options, socket, boot);
    });
    server.on('error', function (error) {
        agent_say(boot, 'root_error', {reason: error.message});
        process.exit(1);
    });
    server.listen(path, function () {
        const owner = owner_set(path, options);
        agent_say(boot, 'root_begin', {socket: path, user: owner, root: (process.getuid !== undefined) && (process.getuid() === 0)});
        shared_keep_start(options, boot);
        mounts_keep_start(options, boot);
        apt_lists_keep_start(state, options, boot);
    });
    for (const signal of ['SIGINT', 'SIGTERM']) {
        process.on(signal, function () {
            stale_remove(path);
            process.exit(0);
        });
    }
}

// Who may ask. The socket is the permission, so it is given to one person by name — the one
// whose session runs the agent — and to nobody else.
function owner_set(path, options)
{
    fs.chmodSync(path, SOCKET_MODE);
    const user = user_from_options(options);
    if (user === '') {
        return null;
    }
    try {
        const uid = parseInt(child_process.execFileSync('id', ['-u', user], {encoding: 'utf8'}).trim(), 10);
        const gid = parseInt(child_process.execFileSync('id', ['-g', user], {encoding: 'utf8'}).trim(), 10);
        fs.chownSync(path, uid, gid);
        return user;
    }
    catch {
        // Not root, or no such person here: the socket keeps the owner it was made with, and
        // the line above says who that is
        return null;
    }
}

// Whose agent this half serves, as it was told when it was installed; '' where nobody said
function user_from_options(options)
{
    return (options.root_for === '') ? (process.env.SUDO_USER || '') : options.root_for;
}

// The shared folders this machine was told to mount, kept mounted with nobody asking: at the
// start, which after a reboot is when nothing is, and on the minute. A try that changes nothing
// says nothing; one that fails says so once per reason.
function shared_keep_start(options, group)
{
    let said = null;
    async function keep() {
        try {
            const answer = await agent_shared(options, {action: 'keep'}, function (stream, text) {
                agent_say(group, 'root_shared_keep_line', {text});
            });
            const failed = (answer.ok === false) ? answer.error : answer.items.filter(v => v.state === 'error').map(v => v.error).join('; ');
            if ((failed !== '') && (failed !== said)) {
                agent_say(group, 'root_shared_keep_error', {reason: failed});
            }
            said = failed;
        }
        catch (error) {
            if (error.message !== said) {
                agent_say(group, 'root_shared_keep_error', {reason: error.message});
            }
            said = error.message;
        }
    }
    setTimeout(keep, SHARED_FIRST_MS);
    setInterval(keep, SHARED_KEEP_MS).unref();
}

// The folders of other machines this one was told to mount, kept mounted with nobody asking,
// as shared folders are: a mount whose sshfs died, or that a reboot took, is mounted again
function mounts_keep_start(options, group)
{
    let said = null;
    async function keep() {
        try {
            const answer = await agent_mounts(options, {action: 'keep'}, function (stream, text) {
                agent_say(group, 'root_mounts_keep_line', {text});
            });
            const failed = (answer.ok === false) ? answer.error : answer.items.filter(v => v.state === 'error').map(v => v.error).join('; ');
            if ((failed !== '') && (failed !== said)) {
                agent_say(group, 'root_mounts_keep_error', {reason: failed});
            }
            said = failed;
        }
        catch (error) {
            if (error.message !== said) {
                agent_say(group, 'root_mounts_keep_error', {reason: error.message});
            }
            said = error.message;
        }
    }
    setTimeout(keep, SHARED_FIRST_MS);
    setInterval(keep, SHARED_KEEP_MS).unref();
}

// apt's package lists kept fresh, with nobody asking: the agent counts what is waiting from
// them, and lists a week old count nothing published that week. What Install would find is
// then what the machine says. A machine without apt has nothing to keep; a fetch that fails
// says why once per reason.
function apt_lists_keep_start(state, options, group)
{
    if (((options.apt === undefined) || (options.apt === '')) && (APT_GET.some(v => fs.existsSync(v)) === false)) {
        return;
    }
    const base = (options.apt_root_dir === undefined) ? '' : options.apt_root_dir;
    let tried = 0;
    let said = null;
    async function keep() {
        const at = agent_apt_lists_at(base);
        const now = Date.now();
        if (((at !== null) && (now - at < LISTS_MAX_AGE_MS)) || (now - tried < LISTS_RETRY_MS)) {
            return;
        }
        tried = now;
        const answer = await agent_apt.refresh(state, options);
        if (answer.skipped) {
            // Install or another fetch is at it: the next look tries again
            tried = 0;
            return;
        }
        if (answer.ok) {
            agent_say(group, 'root_apt_lists_fetched', {took_ms: Date.now() - now, age_ms: (at === null) ? undefined : (now - at)});
            said = null;
            return;
        }
        const reason = reason_of(answer);
        if (reason !== said) {
            agent_say(group, 'root_apt_lists_error', {code: answer.code, reason});
        }
        said = reason;
    }
    function keep_safe() {
        keep().catch(function (error) {
            agent_say(group, 'root_apt_lists_error', {reason: error.message});
        });
    }
    setTimeout(keep_safe, LISTS_FIRST_MS).unref();
    setInterval(keep_safe, LISTS_EVERY_MS).unref();
}

// What apt said of a fetch that failed: its errors, else its last line
function reason_of(answer)
{
    const lines = answer.stderr.split('\n').map(v => v.trim()).filter(v => v !== '');
    const errors = lines.filter(v => v.startsWith('E:'));
    return ((errors.length > 0) ? errors.join(' ') : (lines.pop() || `it ended with ${answer.code}`)).slice(0, 500);
}

// What keeps this half up, taken away. Nothing else on the machine is touched: the unit is
// this program's own, and the folder it runs from stays where it is, as the session half's
// does.
function unit_gone()
{
    const unit = '/etc/systemd/system/serviceman-agent-root.service';
    try {
        child_process.execFileSync('systemctl', ['disable', '--now', 'serviceman-agent-root'], {stdio: 'ignore'});
    }
    catch {
        // Not under systemd, or already disabled; the file below is what is left
    }
    try {
        fs.unlinkSync(unit);
        child_process.execFileSync('systemctl', ['daemon-reload'], {stdio: 'ignore'});
        return {unit: 'taken away'};
    }
    catch (error) {
        return {unit: `left as it is — ${error.message}`};
    }
}

// A socket file left behind by a copy that is gone. Nothing else may be removed: a path that
// is not a socket is somebody's file, and this one refuses to start rather than eat it.
function stale_remove(path)
{
    try {
        if (fs.statSync(path).isSocket()) {
            fs.unlinkSync(path);
        }
    }
    catch {
        // It is not there, which is how it should be
    }
}

// One connection is one job: a line of json says what to do, and everything after it belongs
// to that job alone
function job_read(state, options, socket, group)
{
    let rest = '';
    socket.on('error', function () {
        // The asker went; the job below ends with the socket it was asked over
    });
    socket.on('data', function on_data(chunk) {
        rest += chunk.toString('utf8');
        const at = rest.indexOf('\n');
        if (at === -1) {
            return;
        }
        socket.off('data', on_data);
        const job = job_from_line(rest.slice(0, at));
        if (job === null) {
            reply(socket, false, undefined, 'that is not a job this agent can read');
            return;
        }
        job_run(state, options, socket, job, group);
    });
}

function job_run(state, options, socket, job, group)
{
    function say(stream, text) {
        line_send(socket, stream, text);
    }
    agent_say(group, 'root_job_begin', {method: job.method});
    const promise = method_run(state, options, job, say, group);
    promise.then(function (value) {
        agent_say(group, 'root_job_end_ok', {method: job.method});
        reply(socket, true, value, undefined);
    }, function (error) {
        agent_say(group, 'root_job_end_error', {method: job.method, reason: error.message});
        reply(socket, false, undefined, error.message);
    });
}

async function method_run(state, options, job, say, group)
{
    const method = String(job.method);
    job.params = ((job.params === undefined) || (job.params === null)) ? {} : job.params;
    if (method === 'ping') {
        return {
            at: Date.now(),
            root: (process.getuid !== undefined) && (process.getuid() === 0),
            built: agent_built,
            // Whether something starts it again when it stops. systemd says so by name, and a
            // copy run by hand from a terminal says no — it is never asked to step aside for a
            // new file, because nothing would bring it back.
            supervised: (process.env.INVOCATION_ID !== undefined) && (process.env.SERVICEMAN_ROOT_SUPERVISED !== 'no'),
        };
    }
    if (method === 'restart') {
        // An update replaced the session half's file. This half takes it as its own copy when
        // it is the host's (agent_root_refresh), then ends, and systemd starts the new one —
        // the answer goes first, because after this there is nobody here to answer with.
        const taken = agent_root_refresh(options);
        setTimeout(function () {
            process.exit(0);
        }, 200);
        return Object.assign({stopping: true}, taken);
    }
    if (method === 'port_list') {
        // ss names the holder of a socket only to whoever may read that socket, which for the
        // agent in a person's session is its own and nothing else. Here it is every one on
        // the machine — sshd, resolved, the daemons nobody logs in as.
        return await agent_port_list();
    }
    if (method === 'disk_usage') {
        // du reads only names and sizes, and as the agent's user it cannot read /root,
        // /var/lib/docker or another person's folders: their sizes are the space nobody can find.
        // Here every folder is counted, each one said as du finishes it.
        return await agent_disk_usage.root(job.params, say);
    }
    if (method === 'disk_files') {
        // The biggest files of one of those folders, by name: docker's logs, in folders only
        // root may open, are what fills many a disk. Names and sizes, never what is in a file.
        return await agent_disk_files.read(job.params);
    }
    if (method === 'apt_upgrade') {
        return await agent_apt(state, options, say);
    }
    if (method === 'apt_cancel') {
        return agent_apt.cancel(state);
    }
    if (method === 'ufw') {
        return await agent_ufw(options, job.params);
    }
    if (method === 'security_root') {
        // sshd's own word for what it runs with, and its journal: both are root's to read
        return await agent_security_sshd(options, {root: true});
    }
    if (method === 'security_mend') {
        // What the Security page mends with a click: ssh's passwords off or on again, automatic
        // updates on; each judged by sshd or apt before it holds
        return await agent_security_mend(state, options, job.params);
    }
    if ((method === 'device_open') || (method === 'gpu_open')) {
        // A device of the machine opened to the apps it is given to. The user it is opened to is
        // the one this half was installed for, never one the asker names. The video card is asked for
        // by a name of its own: a root half from before it knows nothing of that name, and is updated
        const user = user_from_options(options);
        if (user === '') {
            throw new Error('the root agent here was not told whose agent it serves: sudo bin/install-root in the agent\'s folder tells it');
        }
        return await agent_device_open(options, user, job.params);
    }
    if (method === 'machine_restart') {
        // The machine restarted into whatever was installed last, a kernel above all: the answer
        // first, the reboot a second on
        return await agent_machine_restart(options, group);
    }
    if (method === 'volume') {
        return await agent_volume(options, job.params, say);
    }
    if (method === 'shared') {
        return await agent_shared(options, job.params, say);
    }
    if (method === 'mounts') {
        return await agent_mounts(options, job.params, say);
    }
    if (method === 'uninstall') {
        // The machine has been taken out of the host's config, and the session half is going
        // with it. What keeps this one up is taken away first, then it ends.
        const gone = unit_gone();
        setTimeout(function () {
            process.exit(0);
        }, 200);
        return gone;
    }
    throw new Error(`the root agent knows nothing called ${JSON.stringify(method)}`);
}

function line_send(socket, stream, text)
{
    socket.write(`${JSON.stringify({type: 'line', stream, text})}\n`);
}

function reply(socket, ok, value, error)
{
    socket.write(`${JSON.stringify({type: 'reply', ok, value, error})}\n`);
    socket.end();
}

function job_from_line(line)
{
    try {
        const job = JSON.parse(line);
        return ((job === null) || (typeof job !== 'object') || (typeof job.method !== 'string')) ? null : job;
    }
    catch {
        return null;
    }
}

module.exports = agent_root_serve;
