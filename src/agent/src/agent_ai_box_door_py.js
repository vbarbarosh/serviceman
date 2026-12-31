// ai_box_door.py: ai-box in a fence, through a door (agent_fence_py). It is written beside fence.py,
// and what it does and how is said at its top.
const agent_ai_box_door_py = `#!/usr/bin/env -S python3 -IB
# ai-box (https://github.com/vbarbarosh/ai-box) in a fence (fence.py). podman, which starts its
# boxes, does not work in there, so the fence has a door: ~/ai-box/bin/run in it hands its folder,
# its words and its terminal to the door out here, and the door starts this machine's own
# ~/ai-box/bin/run with them, on the folders of the fence alone. fence.py --ai-box makes the door.
#
#     python3 ai_box_door.py KEPT FOLDER...           the door, until its input is closed
#     python3 ai_box_door.py --check KEPT FOLDER...   only whether there can be one, or why not
#
# KEPT is the folder of what these boxes keep: a Claude sign-in of their own, their conversations
# and their log. With yours they would read the conversations of all your other boxes.
#
# By another name this file is another program:
#
#     run           in the fence, at ~/ai-box/bin/run: asks the door for a box
#     podman        for ai-box, out here: looks at what a box has mounted before anything runs in
#                   it, and takes the machines near this one off its network, as the fence has it
#     git, socat    for ai-box, out here: its commits, made in a fence. Whoever is in the fence
#                   writes the repository, its settings too, and those name programs to run
import filecmp, json, os, re, shutil, signal, socket, struct, subprocess, sys, tempfile, threading

AI_BOX = os.path.expanduser('~/ai-box')

# Where the door is in the fence
DOOR = '/run/ai-box/door.sock'

# What ai-box is told by its variables: these are folders of the machine, and have to be the fence's
FOLDERS = 'AGENTDIR AGENTS REPOS SOCKETS'.split()
# These are words, or places in the box
WORDS = '''CPUS FRESH GIT MASK MEMORY PIDS READONLY READWRITE REPOS_PICK TERM
    ANTHROPIC_API_KEY CLAUDE_CODE_OAUTH_TOKEN CODEX_API_KEY DEEPSEEK_API_KEY GEMINI_API_KEY
    GROQ_API_KEY MOONSHOT_API_KEY OPENAI_API_KEY OPENROUTER_API_KEY XAI_API_KEY'''.split()
# These are none of the fence's: your servers and your ssh keys, and the video card
REFUSED = 'GPU PROXY TOR'.split()

# What ai-box needs of the variables out here; not your ssh agent's among them
KEPT_VARIABLES = '''DBUS_SESSION_BUS_ADDRESS HOME LANG LOGNAME PATH TMPDIR TZ USER XDG_CONFIG_HOME
    XDG_DATA_HOME XDG_RUNTIME_DIR'''.split()

# More than all the words of a command that Linux takes
BODY_MAX = 4 * 1024 * 1024

def main():
    name, args = os.path.basename(sys.argv[0]), sys.argv[1:]
    if name == 'run':
        ask(args)
    if name == 'podman':
        podman(args)
    if name in ('git', 'socat'):
        in_a_fence(name, args)
    is_check = args[:1] == ['--check']
    kept, *folders = args[1:] if is_check else args
    folders = [os.path.realpath(v) for v in folders]
    why = refusal(kept, folders)
    if why is not None:
        sys.exit(why)
    if not is_check:
        Door(kept, folders).stand()

# In the fence: the box asked for, at this terminal. A window that changes its size is told to the
# door, which is in no window; when this ends, the door sees it, and ends the box
def ask(args):
    signal.signal(signal.SIGINT, signal.SIG_DFL)
    asked = {'cwd': os.getcwd(), 'args': args, 'env': {k: v for k, v in os.environ.items() if k in FOLDERS + WORDS + REFUSED}}
    body = json.dumps(asked).encode()
    try:
        door = socket.socket(socket.AF_UNIX, socket.SOCK_STREAM)
        door.connect(DOOR)
        socket.send_fds(door, [struct.pack('!I', len(body))], [0, 1, 2])
        door.sendall(body)
        signal.signal(signal.SIGWINCH, lambda signum, frame: door.send(b'w'))
        code = read_exactly(door, 1)
    except OSError as error:
        sys.exit(f'ai-box: the door in this fence does not answer: {error}')
    sys.exit('ai-box: the door in this fence has closed' if code == b'' else code[0])

# Why the fence can have no such door, with the command that mends it on a line of its own when
# there is one, or None
def refusal(kept, folders):
    if os.geteuid() == 0:
        return "ai-box opens its boxes as a plain user, and this machine's agent runs as root"
    real = os.path.realpath(AI_BOX)
    if not os.path.isfile(f'{real}/bin/run'):
        return 'there is no ~/ai-box on this machine\\ngit clone https://github.com/vbarbarosh/ai-box ~/ai-box && ~/ai-box/bin/configure && ~/ai-box/bin/build'
    for folder in folders:
        if any(is_within(v, folder) or is_within(folder, v) for v in (real, os.path.realpath(kept))):
            return f'{folder} holds ai-box itself, or a part of it: whoever writes there could change what starts the boxes. Name folders beside it'
    if shutil.which('podman') is None:
        return "podman, which starts ai-box's boxes, is not on this machine\\n~/ai-box/bin/configure"
    if (not os.access(f'{real}/data/extras/npm/current/bin/claude', os.X_OK)) or (subprocess.run(['podman', 'image', 'exists', 'ai-box'], stderr=subprocess.DEVNULL).returncode != 0):
        return 'ai-box has not been built on this machine\\n~/ai-box/bin/build'
    return None

class Door:
    def __init__(self, kept, folders):
        self.kept, self.folders = os.path.abspath(kept), folders
        self.boxes, self.lock, self.is_closed = set(), threading.Lock(), False

    def stand(self):
        place = tempfile.mkdtemp(prefix='ai-box-door-')
        os.chdir(place)    # a socket's own path may not be long
        listening = socket.socket(socket.AF_UNIX, socket.SOCK_STREAM)
        listening.bind('door.sock')
        listening.listen()
        print(place, flush=True)
        threading.Thread(target=self.listen, args=(listening,), daemon=True).start()

        # Open until whoever made the fence closes it, or is gone: then no box is left behind
        sys.stdin.read()
        with self.lock:
            self.is_closed = True
        boxes = list(self.boxes)
        for box in boxes:
            tell(box, signal.SIGHUP)
        for box in boxes:
            box.wait()
        shutil.rmtree(place)

    def listen(self, listening):
        while True:
            conn, address = listening.accept()
            threading.Thread(target=self.serve, args=(conn,), daemon=True).start()

    # One box, from its asking to its end. What goes wrong is said where it was asked for
    def serve(self, conn):
        fds = []
        try:
            head, fds, flags, address = socket.recv_fds(conn, 4, 3)
            length = struct.unpack('!I', head)[0]
            if (len(fds) != 3) or (length > BODY_MAX):
                raise ValueError('this is no request for a box')
            asked = json.loads(read_exactly(conn, length))
            why = self.refused(asked)
            code = 1 if why is not None else self.box(conn, fds, asked)
        except Exception as error:
            why, code = f'the box could not be started: {error}', 1
        try:
            if (why is not None) and (len(fds) == 3):
                os.write(fds[2], f'ai-box: {why}\\n'.encode())
            conn.sendall(bytes([code]))
        except OSError:
            pass    # whoever asked is gone
        finally:
            conn.close()
            for fd in fds:
                os.close(fd)

    # Why this box is none of the fence's, or None
    def refused(self, asked):
        names = ', '.join(self.folders)
        if not self.is_ours(asked['cwd']):
            return f"a box opens on a folder of this fence, {names}, and {asked['cwd']} is in none"
        for name, value in asked['env'].items():
            if (name in REFUSED) and (value not in ('', '0')):
                return f'{name} is not for a box asked for from a fence'
            if (name in FOLDERS) and (value != '') and (not self.is_ours(os.path.join(asked['cwd'], value))):
                return f'{name} names {value}, which is in no folder of this fence: {names}'
        return None

    def is_ours(self, path):
        return any(is_within(os.path.realpath(path), v) for v in self.folders)

    # ai-box's own bin/run, at the terminal of whoever asked, and in no session of theirs
    def box(self, conn, fds, asked):
        env = {k: v for k, v in os.environ.items() if (k in KEPT_VARIABLES) or k.startswith('LC_')}
        env.update({'REPOS': '', 'SOCKETS': ''})
        env.update({k: v for k, v in asked['env'].items() if k in FOLDERS + WORDS})
        env.update({'PATH': f"{self.kept}/path:{env['PATH']}", 'AI_BOX_DOOR': json.dumps({'kept': self.kept, 'folders': self.folders})})
        place_make(self.kept)
        with self.lock:
            if self.is_closed:
                return 1
            box = subprocess.Popen([f'{self.kept}/bin/run'] + asked['args'], cwd=asked['cwd'], env=env, stdin=fds[0], stdout=fds[1], stderr=fds[2], start_new_session=True)
            self.boxes.add(box)
        threading.Thread(target=hear, args=(conn, box), daemon=True).start()
        code = box.wait()
        self.boxes.remove(box)
        return code if code >= 0 else 128 - code

# Whoever asked for the box: a byte for a window that changed its size, and nothing once they are
# gone
def hear(conn, box):
    while True:
        try:
            said = conn.recv(1)
        except OSError:
            said = b''
        tell(box, signal.SIGWINCH if said == b'w' else signal.SIGHUP)
        if said == b'':
            return

def tell(box, signum):
    if box.poll() is None:
        try:
            os.killpg(box.pid, signum)
        except ProcessLookupError:
            pass    # it ended meanwhile

# ai-box keeps what its boxes have to keep beside its bin/run. So these have a bin/run of their own,
# a copy, taken again once ai-box has another; all else of it is linked to. The programs that this
# file is for ai-box are links to it, first in the PATH
def place_make(kept):
    real = os.path.realpath(AI_BOX)
    os.makedirs(kept, mode=0o700, exist_ok=True)
    for folder in ('bin', 'data', 'path'):
        os.makedirs(f'{kept}/{folder}', exist_ok=True)
    links = {v: f'{real}/{v}' for v in ('bin/build', 'data/extras', 'files')}
    links.update({f'path/{v}': os.path.realpath(__file__) for v in ('git', 'podman', 'socat') if shutil.which(v) is not None})
    for name, target in links.items():
        if (not os.path.islink(f'{kept}/{name}')) or (os.readlink(f'{kept}/{name}') != target):
            swap_in(f'{kept}/{name}', lambda v: os.symlink(target, v))
    if (not os.path.exists(f'{kept}/bin/run')) or (not filecmp.cmp(f'{real}/bin/run', f'{kept}/bin/run', shallow=False)):
        swap_in(f'{kept}/bin/run', lambda v: shutil.copy(f'{real}/bin/run', v))

# In one go: another box of this fence may be reading the one that is there
def swap_in(path, make):
    aside = tempfile.mkdtemp(prefix='.new-', dir=os.path.dirname(path))
    make(f'{aside}/new')
    os.replace(f'{aside}/new', path)
    os.rmdir(aside)

# The commits of a box, and all that ai-box asks of git, in a fence with no network: git there finds
# neither your keys nor your settings, and is told your name
def in_a_fence(name, args):
    fence = fence_py()
    folders = json.loads(os.environ['AI_BOX_DOOR'])['folders']
    # ai-box's scripts for a box are in a folder of this start: socat listens in it, and runs them
    folders += [os.path.dirname(v[len('EXEC:'):]) for v in args if v.startswith('EXEC:')]
    said = {v: subprocess.run([other_program('git'), 'config', '--global', f'user.{v}'], stdout=subprocess.PIPE, text=True).stdout.strip() for v in ('name', 'email')}
    os.environ['SERVICEMAN_FENCE_ENV'] = json.dumps({f'GIT_{who}_{v.upper()}': said[v] for who in ('AUTHOR', 'COMMITTER') for v in said if said[v] != ''})
    fence.keys_leave()
    child = fence.fence(folders, os.getcwd(), [name] + args, False, stdin=subprocess.DEVNULL)
    sys.exit(child.wait())

# podman, for ai-box alone. A folder was one of the fence's when it was asked for, but whoever is in
# the fence can put a link to anywhere in its place before podman mounts it. So the box is made with
# all its mounts, and before anything runs in it the kernel says what each of them is. Its network
# then has the internet and no machine near this one, and nothing in a box can change that
def podman(args):
    fence, program = fence_py(), other_program('podman')
    if args[:1] != ['run']:
        os.execv(program, ['podman'] + args)
    made = subprocess.run([program, 'create'] + args[1:], stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, text=True)
    if made.returncode != 0:
        sys.exit(made.returncode)
    box = made.stdout.split()[-1]
    if subprocess.run([program, 'init', box], stdout=subprocess.DEVNULL).returncode != 0:
        why = 'the box did not start'
    else:
        try:
            pid, names = subprocess.run([program, 'inspect', '--format', '{{.State.Pid}} {{.ResolvConfPath}}', box], stdout=subprocess.PIPE, text=True).stdout.split()
            why = stranger(box, pid, os.path.dirname(args[args.index('--cidfile') + 1]))
            with open(names) as f:
                names_at = next(v.split()[1] for v in f if v.startswith('nameserver '))
            fence.near_off(fence.near(), names_at, [program, 'unshare', 'nsenter', '-t', pid, '-n'])
        except Exception as error:
            why = f'what the box would reach could not be looked at: {error}'
    if why is not None:
        subprocess.run([program, 'rm', '-f', '-t', '0', box], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        sys.exit(f'ai-box: {why}')
    os.execv(program, ['podman', 'start', '--attach', '--interactive', box])

# What a box has mounted that is neither of the fence's folders nor of its own making, or None
def stranger(box, pid, run):
    door = json.loads(os.environ['AI_BOX_DOOR'])
    here = mounts('self')
    nodes = [f'/dev/{v}' for v in ('full', 'fuse', 'net/tun', 'null', 'random', 'tty', 'urandom', 'zero')]
    ours = [lies_at(v, here) for v in door['folders'] + [door['kept'], run] + nodes if os.path.exists(v)]
    # A disk mounted in one of the folders goes with it
    ours += [(v['device'], v['root']) for v in here if any(is_within(v['place'], vv) for vv in door['folders'])]
    devices = {v['device'] for v in here}
    for mount in mounts(pid):
        place, root, kind = mount['place'], mount['root'], mount['kind']
        if any((device == mount['device']) and is_within(root, path) for device, path in ours):
            continue
        # Its image, and ai-box's programs under what it writes over them
        if (place == '/') or ((place == '/opt/extras') and (kind in ('fuse.fuse-overlayfs', 'overlay'))):
            continue
        # podman's own: the box's names, and the first program in it
        if (f'/{box}/userdata/' in root) or ((place == '/run/podman-init') and root.endswith('/catatonit')):
            continue
        # The kernel's, made for this box
        if (kind in ('cgroup2', 'devpts', 'mqueue', 'proc', 'sysfs', 'tmpfs')) and ((mount['device'] not in devices) or (place in ('/sys', '/sys/fs/cgroup'))):
            continue
        return f'{place} of the box would be {named(mount, here)} of this machine, which is in no folder of the fence'
    return None

# What a mount of another process is by its name here: the kernel gives its path on its own disk
def named(mount, here):
    for v in here:
        if (v['device'] == mount['device']) and is_within(mount['root'], v['root']):
            return os.path.normpath(os.path.join(v['place'], os.path.relpath(mount['root'], v['root'])))
    return mount['root']

# The mounts a process sees: the device of each, what of it is mounted, and where
def mounts(pid):
    out = []
    with open(f'/proc/{pid}/mountinfo', errors='surrogateescape') as f:
        for line in f:
            left, right = line.split(' - ', 1)
            number, parent, device, root, place = [re.sub(r'\\\\(\\d{3})', lambda v: chr(int(v[1], 8)), v) for v in left.split(' ')[:5]]
            out.append({'number': number, 'device': device, 'root': root, 'place': place, 'kind': right.split(' ')[0]})
    return out

# Where a file or a folder lies: its device, and its path in there
def lies_at(path, here):
    fd = os.open(path, os.O_PATH)
    try:
        with open(f'/proc/self/fdinfo/{fd}') as f:
            number = next(v.split()[1] for v in f if v.startswith('mnt_id:'))
        mount = next(v for v in here if v['number'] == number)
        inner = os.path.relpath(os.readlink(f'/proc/self/fd/{fd}'), mount['place'])
        return mount['device'], os.path.normpath(f"{mount['root'].rstrip('/')}/{inner}")
    finally:
        os.close(fd)

# fence.py, beside this file out here; in the fence it is not there
def fence_py():
    sys.path.append(os.path.dirname(os.path.realpath(__file__)))
    import fence
    return fence

# The machine's own program of a name that is ours in the PATH of ai-box
def other_program(name):
    ours = json.loads(os.environ['AI_BOX_DOOR'])['kept'] + '/path'
    return shutil.which(name, path=':'.join(v for v in os.environ['PATH'].split(':') if v != ours))

def is_within(path, folder):
    return (path + '/').startswith(folder.rstrip('/') + '/')

# As many bytes, or none when the other end is gone before that
def read_exactly(conn, length):
    out = b''
    while len(out) < length:
        more = conn.recv(length - len(out))
        if more == b'':
            return b''
        out += more
    return out

if __name__ == '__main__':
    main()
`;

module.exports = agent_ai_box_door_py;
