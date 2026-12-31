// fence.py: the program that opens the terminals of a fenced token on a machine. The agent writes
// it into its own folder (agent_fence_argv), where a person can read it and run it by hand; what it
// does and how is said at its top.
const agent_fence_py = `#!/usr/bin/python3
# A terminal that sees the folders it is given and the programs of this machine, and nothing else of
# it: no other file, no other process, no network. ServiceMan's agent wrote this file here and opens
# the terminals of a fenced token with it; run by hand, it shows what whoever holds the token sees.
#
#     python3 fence.py ~/notes               a shell that sees ~/notes
#     python3 fence.py ~/notes -- npm test   one command in place of the shell
#     python3 fence.py --internet ~/notes    the internet too, but no machine near this one
#     python3 fence.py --ai-box KEPT ~/notes ai-box's boxes too, on ~/notes (ai_box_door.py)
#     python3 fence.py --check ~/notes       only whether this machine can make it, and if not, why
#
# bubblewrap (bwrap) makes it: a world with files, processes and a network of its own. The folders
# are put into it where they are on the machine, and /usr, the programs, to be read alone. Its home
# and /tmp are empty at every start and live in memory. When its shell ends, what else runs in it
# is told to hang up, has 5 seconds, and ends with it. The internet comes through pasta.
import argparse, ctypes, errno, glob, ipaddress, json, os, pwd, shlex, shutil, signal, struct, subprocess, sys, termios, time

HOME = os.path.expanduser('~')
AI_BOX_DOOR = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'ai_box_door.py')
USER = pwd.getpwuid(os.getuid()).pw_name
PATH = '/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin'.split(':')

# What programs read in /etc to start at all: names, certificates, fonts, the settings of a
# language. The rest is this machine's own: its hosts, its services and their passwords
ETC = '''ImageMagick-* alternatives ca-certificates crypto-policies fonts gai.conf host.conf inputrc
    java-* ld.so.cache ld.so.conf ld.so.conf.d localtime lsb-release magic mime.types nanorc
    nsswitch.conf os-release perl php/*/cli/conf.d php/*/mods-available pki/ca-trust pki/tls/cert.pem
    pki/tls/certs pki/tls/openssl.cnf protocols python3* services ssl/certs ssl/openssl.cnf terminfo
    timezone vim'''.split()

# What runs the shell in the fence. The fence ends when this does, and takes with it whatever is
# still in there: first each is told to hang up, as when a terminal is closed, and may save its work
SHELL_RUN = '''
trap : HUP
"$@"
code=$?
kill -s HUP -- -1 2> /dev/null
n=0
while [ $n -lt 50 ] && kill -s 0 -- -1 2> /dev/null; do
    sleep 0.1
    n=$((n + 1))
done
exit $code
'''

# Every network that is no internet, and where the fence asks for names: pasta passes that on to
# whom this machine asks
NEAR = '''10.0.0.0/8 100.64.0.0/10 169.254.0.0/16 172.16.0.0/12 192.168.0.0/16 224.0.0.0/3
    fc00::/7 fe80::/10 ff00::/8'''.split()
NAMES_AT = '169.254.1.1'
# No port of this machine leads into the fence and none of the fence's to this machine: as it
# comes, pasta passes on both, and answers for this machine at its gateway's address
PASTA = f'pasta --quiet --config-net -t none -u none -T none -U none --no-map-gw --dns-forward {NAMES_AT} --'.split()

# What a machine wants for a fence, the last two for one with the internet, the last for ai-box's
# boxes too: the package, the program looked for, and what it does
PACKAGES = (
    ('bubblewrap', 'bwrap', 'bubblewrap, which makes the fence,'),
    ('passt', 'pasta', 'pasta, which brings the internet into it,'),
    ('iproute2', 'ip', 'ip, which keeps it off the machines near this one,'),
)

# The files of AppArmor's that let these programs make a world of their own (is_kept_by_apparmor)
APPARMOR = "for p in {}; do printf 'abi <abi/4.0>,\\\\ninclude <tunables/global>\\\\nprofile %s /usr/bin/%s flags=(unconfined) {{\\\\n    userns,\\\\n}}\\\\n' $p $p | sudo tee /etc/apparmor.d/$p; sudo apparmor_parser -r /etc/apparmor.d/$p; done"

# keyctl's number on each kind of machine and python, 4 bytes wide or 8
KEYCTL = {('aarch64', 4): 311, ('aarch64', 8): 219, ('armv7l', 4): 311, ('riscv64', 8): 219, ('x86_64', 8): 250}
KEYCTL_JOIN_SESSION_KEYRING = 1

def main():
    args, command = sys.argv[1:], []
    if args == ['--in-pasta']:
        in_pasta(json.loads(os.environ['FENCE']))
    if '--' in args:
        args, command = args[:args.index('--')], args[args.index('--') + 1:]
    parser = argparse.ArgumentParser(usage='fence.py [--check] [--internet] [--ai-box KEPT] [--start FOLDER] FOLDER... [-- COMMAND...]')
    parser.add_argument('--check', action='store_true', help='only say whether this machine can make it')
    parser.add_argument('--internet', action='store_true', help='the internet too, but no machine near this one')
    parser.add_argument('--ai-box', metavar='KEPT', help="ai-box's boxes too, on these folders; what they keep is in the folder KEPT")
    parser.add_argument('--start', metavar='FOLDER', help='where it starts, in one of the folders; the first of them')
    parser.add_argument('folders', nargs='+', metavar='FOLDER', help='what it sees, to read and to write')
    asked = parser.parse_args(args)
    folders = outermost([os.path.abspath(os.path.expanduser(v)) for v in asked.folders])
    start = folders[0] if asked.start is None else os.path.abspath(os.path.expanduser(asked.start))
    why = refusal(folders, start, asked.internet, asked.ai_box)
    if why is not None:
        sys.exit(why)
    if asked.check:
        return
    if command == []:
        print(f"Fenced: {', '.join(folders)} to read and write, and the programs of this machine. Nothing else of it, {'the internet, but no machine near this one' if asked.internet else 'no network'}.{'' if asked.ai_box is None else ' ~/ai-box/bin/run opens its boxes on these folders.'}", flush=True)
    door = None if asked.ai_box is None else ai_box_door(asked.ai_box, folders)
    child = fence(folders, start, command or ['/bin/bash'], asked.internet, door)

    # What is typed is for the shell in there, and so is a hang-up
    for name in (signal.SIGINT, signal.SIGQUIT, signal.SIGTSTP, signal.SIGTTOU):
        signal.signal(name, signal.SIG_IGN)
    signal.signal(signal.SIGHUP, lambda signum, frame: hang_up(child, 3 if asked.internet else 2))
    code = child.wait()
    if os.isatty(0):
        # Run by hand, there is a shell outside at this terminal: it has it back, and what a
        # program in there put into it to be typed is dropped, or that shell would run it
        os.tcsetpgrp(0, os.getpgrp())
        termios.tcflush(0, termios.TCIFLUSH)
    sys.exit(code)

# A folder inside another of them is there with it. Asked for by itself it would be wherever its
# name leads: whoever writes in the outer one can make it a link to anything
def outermost(folders):
    out = []
    for folder in sorted(set(folders), key=folders.index):
        if not any((v != folder) and folder.startswith(v.rstrip('/') + '/') for v in folders):
            out.append(folder)
    return out

# Why there can be no such fence on this machine, with the command that mends it on a line of its
# own when there is one, or None
def refusal(folders, start, internet, ai_box):
    for folder in folders:
        real = os.path.realpath(folder)
        if not os.path.isdir(real):
            return f'{folder} is no folder of this machine' + ('' if os.path.lexists(folder) else f'\\nmkdir -p {shlex.quote(folder)}')
        for inside, said in ((HOME, 'your home'), (__file__, 'the fence itself')):
            if (os.path.realpath(inside) + '/').startswith(real.rstrip('/') + '/'):
                return f'{folder} holds {said}: whoever writes there is not kept apart from this machine. Name folders in it'
    wanting = [(package, said) for package, program, said in PACKAGES if ((program == 'bwrap') or internet or ((program == 'ip') and (ai_box is not None))) and (shutil.which(program) is None)]
    kept = [v for v in ('bwrap', 'pasta') if ((v == 'bwrap') or internet) and is_kept_by_apparmor(v)]
    mend = APPARMOR.format(' '.join(kept))
    if wanting != []:
        command = f"sudo apt-get update && sudo apt-get install -y {' '.join(package for package, said in wanting)}"
        if kept != []:
            command += f' && {mend}'
        return f"{' and '.join(said for package, said in wanting)} {'is' if len(wanting) == 1 else 'are'} not on this machine\\n{command}"
    why = keys_leave()
    if why is not None:
        return why
    child = fence(folders, start, ['true'], internet, stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)
    said = '; '.join(child.communicate()[1].decode('utf8', 'replace').strip().split('\\n'))
    if (child.returncode == 0) and (ai_box is None):
        return None
    if child.returncode == 0:
        checked = subprocess.run([sys.executable, '-I', AI_BOX_DOOR, '--check', ai_box] + folders, stderr=subprocess.PIPE, text=True)
        return None if checked.returncode == 0 else checked.stderr.strip()
    if "Can't chdir" in said:
        return f'there is no folder {start} in the fence'
    if kept != []:
        return f"AppArmor lets {' and '.join(kept)} make no fence on this machine: {said}\\n{mend}"
    return f'bubblewrap makes no fence on this machine: {said}'

# Whether AppArmor keeps a program from making a world of its own, as both do, for want of a file
# that lets it: Ubuntu does from 24.04 on. pasta's comes with its package, but for that of 24.04
def is_kept_by_apparmor(program):
    if file_read('/proc/sys/kernel/apparmor_restrict_unprivileged_userns').strip() != '1':
        return False
    if (program == 'pasta') and ('UBUNTU_CODENAME=noble' not in file_read('/etc/os-release')):
        return False
    return glob.glob(f'/etc/apparmor.d/*{program}*') == []

# The kernel keeps keys with a login (a kerberos ticket, an encrypted folder's), and whatever the
# login starts can read them: from here on there is a ring of its own, an empty one. Where the
# kernel keeps none, or lets no one ask, there is nothing to leave
def keys_leave():
    number = KEYCTL.get((os.uname().machine, struct.calcsize('P')))
    if number is None:
        return f'no fence on a machine of this kind yet: {os.uname().machine}'
    libc = ctypes.CDLL(None, use_errno=True)
    if (libc.syscall(number, KEYCTL_JOIN_SESSION_KEYRING, None) < 0) and (ctypes.get_errno() not in (errno.ENOSYS, errno.EPERM)):
        return f'the keys this machine keeps for you stay in sight: {os.strerror(ctypes.get_errno())}'
    return None

# The door for ai-box, and where the fence finds it. It stands out here, in no terminal, until this
# program ends, however it does: then its end of the pipe closes
def ai_box_door(kept, folders):
    child = subprocess.Popen([sys.executable, '-I', AI_BOX_DOOR, kept] + folders, stdin=subprocess.PIPE, stdout=subprocess.PIPE, start_new_session=True, text=True)
    place = child.stdout.readline().strip()
    if place == '':
        sys.exit('the door for ai-box did not open')
    return child, place

def fence(folders, start, command, internet, door=None, **options):
    uid, gid = os.getuid(), os.getgid()
    words = ['--unshare-user', '--unshare-all', '--uid', str(uid), '--gid', str(gid), '--cap-drop', 'ALL', '--die-with-parent']
    words += ['--ro-bind', '/usr', '/usr', '--proc', '/proc', '--dev', '/dev', '--tmpfs', '/tmp', '--dir', '/run', '--dir', '/var/tmp', '--dir', HOME]
    for name in ('bin', 'lib', 'lib32', 'lib64', 'libx32', 'sbin'):
        if os.path.islink(f'/{name}'):
            words += ['--symlink', os.readlink(f'/{name}'), f'/{name}']
        elif os.path.isdir(f'/{name}'):
            words += ['--ro-bind', f'/{name}', f'/{name}']
    for path in sorted(v for vv in ETC for v in glob.glob(f'/etc/{vv}') if os.path.exists(v)):
        words += ['--ro-bind', path, path]
    files = {
        '/etc/passwd': f'root:x:0:0::/root:/bin/false\\n{USER}:x:{uid}:{gid}::{HOME}:/bin/bash\\nnobody:x:65534:65534::/:/bin/false\\n',
        '/etc/group': f'root:x:0:\\n{USER}:x:{gid}:\\nnogroup:x:65534:\\n',
        '/etc/hosts': f'127.0.0.1 localhost {os.uname().nodename}\\n::1 localhost\\n',
    }
    if internet:
        words += ['--share-net']
        files['/etc/resolv.conf'] = f'nameserver {NAMES_AT}\\n'
    for folder in folders:
        real = os.path.realpath(folder)
        words += ['--bind', real, real]
        if real != folder:
            words += ['--symlink', real, folder]
    if door is not None:
        words += ['--ro-bind', door[1], '/run/ai-box', '--ro-bind', AI_BOX_DOOR, f'{HOME}/ai-box/bin/run']
    for name, value in variables().items():
        words += ['--setenv', name, value]
    made = {'words': words + ['--chdir', start], 'files': files, 'command': command}
    env = {'PATH': os.environ.get('PATH', os.defpath)}
    if internet:
        made['near'] = near()
        # At a terminal pasta is not heard: a program may be drawing there, and Ubuntu 24.04's
        # opens with a complaint that it knows no name server, though it asks one
        made['is_terminal'] = (options == {}) and os.isatty(0) and os.isatty(2)
        if made['is_terminal']:
            options['stderr'] = subprocess.DEVNULL
        return subprocess.Popen(PASTA + [sys.executable, '-I', os.path.abspath(__file__), '--in-pasta'], env={**env, 'FENCE': json.dumps(made)}, **options)
    line, opened = bwrap_line(made)
    child = subprocess.Popen(line, env=env, pass_fds=opened, **options)
    for file in opened:
        os.close(file)
    return child

# The command, and the files it reads its own words from: they live in memory and are no words of
# the command, which everyone on this machine can read, and a variable may be a secret
def bwrap_line(made):
    opened = []

    def in_memory(text):
        opened.append(os.memfd_create('fence'))
        os.write(opened[-1], text.encode())
        os.lseek(opened[-1], 0, os.SEEK_SET)
        return str(opened[-1])

    words = [v for path, text in made['files'].items() for v in ('--ro-bind-data', in_memory(text), path)] + made['words']
    return ['bwrap', '--args', in_memory('\\0'.join(words) + '\\0'), '/bin/sh', '-c', SHELL_RUN, 'fence'] + made['command'], opened

# The networks near this machine, its own among them: each once, for two links of a machine may have
# the same one, and a rule is not taken twice
def near():
    addresses = json.loads(subprocess.run(['ip', '-json', 'address'], stdout=subprocess.PIPE, check=True).stdout)
    own = [str(ipaddress.ip_interface(f"{v['local']}/{v['prefixlen']}").network) for vv in addresses for v in vv['addr_info'] if 'local' in v]
    return list(dict.fromkeys(NEAR + own))

# Takes the ways to them off a network, this one or the one that a command leads into. Names are
# asked for at one address, which stays. A machine may have no IPv6 at all
def near_off(networks, names_at, command=()):
    rules = [f'rule add pref 1 to {names_at} dport 53 lookup main'] + [f'rule add pref 2 to {v} unreachable' for v in networks]
    kinds = [('-4', '.')] + ([('-6', ':')] if os.path.exists('/proc/net/if_inet6') else [])
    for flag, mark in kinds:
        subprocess.run([*command, 'ip', flag, '-batch', '-'], input='\\n'.join(v for v in rules if mark in v) + '\\n', text=True, check=True)

# The second half of a fence with the internet, run by pasta in a network of its own: the ways to
# the machines near this one are taken off it, and the fence is made there
def in_pasta(made):
    near_off(made['near'], NAMES_AT)
    if made['is_terminal']:
        os.dup2(0, 2)
    line, opened = bwrap_line(made)
    for file in opened:
        os.set_inheritable(file, True)
    os.execvpe('bwrap', line, {'PATH': os.environ['PATH']})

# The variables of the shell: none of this machine's but how to write and draw, and those it is
# given. They come as JSON, in one, so that none of them is a variable of a program out here
def variables():
    out = {k: v for k, v in os.environ.items() if (k in ('COLORTERM', 'LANG', 'LANGUAGE', 'TERM', 'TZ')) or k.startswith('LC_')}
    more = [v for v in os.environ.get('PATH', '').split(':') if v.startswith('/usr/') and (v not in PATH)]
    out.update({'HOME': HOME, 'USER': USER, 'LOGNAME': USER, 'SHELL': '/bin/bash', 'PATH': ':'.join(PATH + more), 'PS1': '(fenced) \\\\u@\\\\h:\\\\w\\\\$ '})
    out.update(json.loads(os.environ.get('SERVICEMAN_FENCE_ENV', '{}')))
    return out

# To everything of this terminal that is in the fence: it has a number in there besides its own out
# here, and with the internet one more, in pasta's. The shell is number 3: while the fence is still
# being made there is none yet, and it is waited for, or it would never hear of it
def hang_up(child, depth):
    while os.waitid(os.P_PID, child.pid, os.WEXITED | os.WNOHANG | os.WNOWAIT) is None:
        inside = {}
        for name in filter(str.isdigit, os.listdir('/proc')):
            numbers = [v.split()[1:] for v in file_read(f'/proc/{name}/status').split('\\n') if v.startswith('NSpid:')]
            try:
                if (numbers != []) and (len(numbers[0]) >= depth) and (os.getsid(int(name)) == os.getsid(0)):
                    inside[int(name)] = numbers[0][-1]
            except ProcessLookupError:
                continue
        if '3' in inside.values():
            for pid in inside:
                try:
                    os.kill(pid, signal.SIGHUP)
                except ProcessLookupError:
                    continue
            return
        time.sleep(0.05)

def file_read(path):
    try:
        with open(path) as f:
            return f.read()
    except OSError:
        return ''

if __name__ == '__main__':
    main()
`;

module.exports = agent_fence_py;
