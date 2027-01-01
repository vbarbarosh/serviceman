# Machines

A machine that carries services for this host, a VPS or the very machine serviceman runs on, is a
remote in the config. It runs `serviceman-agent`, which dials this host and waits for orders.
serviceman never dials out, so the machine needs no open port, no public address and no key of
yours — a box behind NAT works.

serviceman itself starts nothing: every container and every program is the work of an agent.
A `docker` or a `shell` service names the remote it runs on, and a config with no remote can
serve folders of pages and give addresses to what already runs, and nothing more.

The address stays here. `grafana.example.com` still points at the serviceman host; the
container runs on the remote, and every request rides back through the link the agent
dialled. The visitor sees no difference.

## Add a remote

**New machine** on the control page asks in three steps, step by step or on one page. **Name**:
its name and a title for the page (its tags, which a service can ask for as `#eu` instead of a
name, are written in the config, for now); **Next** makes the token for you and writes it to the config. **Connect**: the one command to
run on that machine, as the user that will run its services, its token as dots and a **Copy**
beside it. It is the command of the machine's **Install** tab: the agent goes into a folder of its
own, `~/serviceman-agent`, and is kept up by systemd, where there is one. The page waits, live,
until that agent dials in, and moves on by itself to **Connected**: the machine online, and what it
said of itself (system, cores, memory, agent), with **Add service**, New service with that
machine picked. It is under **Machines** from **Next** on, `Not connected` until then,
its page open on **Install**, which holds every other way to put the agent there. The address is
serviceman's own name on the tailnet, as tailscale in its image says (`serviceman.tail1234.ts.net`,
at the control port), which every machine on the tailnet reaches; off a tailnet it is the address
the page was opened on, to change for one the machine can reach. **Machines that join by
themselves** starts its command with the same address.

By hand it is the same thing, with a secret of your own:

    openssl rand -hex 32

```json
"remotes": [
    {"name": "vps1", "title": "Example VPS", "token": "0c0f…a91b"}
]
```

## Put the agent on the machine

Three ways to the same agent. It needs node and nothing else — no npm install, no build.
On a machine with no node, the install line says so before anything else, before the
password `--root` asks for, and prints the command that puts node, one file, in `~/bin`; the
same install line run again finds it there. Any node runs it; reading a SQLite file in Files
([A SQLite file](databases.md#a-sqlite-file)) wants node 22.16 or later, whose `node:sqlite` is
whole, and an older one says so on Browse.

A machine's page has them all on its **Install** tab (the first until its agent has dialled in;
later, while it is away, under **More ▾** and **Install agent** in its head), in two cards.
**Install command** is the one command, to
run there as yourself: where it dials (**URL**, this serviceman as that machine reaches it,
with `URL | Socket` beside the field where the config gives both ways in), **Root agent** (for mounts, the firewall and updates; it asks your password once), the command with its
token as dots and **Copy**. It needs node, keeps its token beside it,
and comes up again after a reboot where there is systemd. **Other ways**, for a machine where the
command cannot run, is a tab each, its steps numbered, each with its command and **Copy**:
**Without Node** (node in `~/bin`, then the one command), **Manual** (the agent fetched, then run),
**Docker** (the image made from the repository, then the container) and **Download** (the agent
downloaded, taken there, then run). Every field and command is as
wide as its card, a long one wrapping inside its block; on a phone the field's label is over it,
and each **Copy** under its command.

### One file

```
mkdir -p ~/serviceman-agent && curl -fsSL https://serviceman.example.com/api/v1/agent.js -o ~/serviceman-agent/agent.js
SERVICEMAN_LOG_DIR=~/serviceman-agent/logs node ~/serviceman-agent/agent.js --url https://serviceman.example.com --token 0c0f…a91b
```

**It has a folder of its own**, the one the install line makes: whatever the agent keeps
(`servermon.js`, its sockets, `metrics/`) is beside its file, wherever that is.

**The log folder is where the numbers come from.** `SERVICEMAN_LOG_DIR` gives the agent one,
here `logs` beside the file: its own log goes into `agent/` there, and
servermon, which measures the machine every second, into `servermon/`. Without one the machine
dials in but shows no numbers, as
[What the host knows about a remote](#what-the-host-knows-about-a-remote) says.

**The token is the whole introduction.** serviceman looks up the remote that holds it, so the
agent gives no name and cannot claim one it has no token for. One token, one machine: while an
agent holds the link, a second one on the same token is refused rather than taking it over.

serviceman builds that file out of its own modules every time it is asked for, so it can
never be out of date. To carry it over yourself instead, `bin/agent-bundle` writes the same
file here.

| Option        | What it is                                                                       |
|---------------|----------------------------------------------------------------------------------|
| `--url`       | Where serviceman answers, or a socket file. `SERVICEMAN_URL`.                    |
| `--token`     | The token of this machine. `SERVICEMAN_TOKEN`.                                   |
| `--dir`       | The folder whose free space is reported. `SERVICEMAN_DIR`, default `/`.          |
| `--docker`    | The docker command on that machine. `SERVICEMAN_DOCKER`. Without it, `docker`, or `podman` where there is no docker ([Docker or podman](#docker-or-podman)). |
| `--tailscale` | The tailscale command, which says its name on the tailnet. `SERVICEMAN_TAILSCALE`. |
| `--once`      | Dial once and exit when the link drops, instead of dialling again.               |

### Docker or podman

A program that names no `image` needs neither. For containers the agent uses the machine's docker,
or its podman when there is no docker, and says which on the machine's Overview: `docker 28.0.0`,
`podman 4.9.3`. A `docker` that is podman under docker's name, the package `podman-docker`, is
podman. `--docker` says it instead, and is obeyed.

**Podman can be the agent's own user's**, with no root on the machine:

    sudo apt install podman catatonit

`catatonit` is a tiny program that stands first in the container and hands a stop on to the app. An
app that is the first process itself does not hear a stop, unless it was written to: podman waits
ten seconds, then kills it. Docker has a helper like it built in. Ubuntu's podman brings `catatonit`
along, unless recommended packages are switched off; without it a program in an image does not
start, and its page says so. The agent's install line turns lingering on, which keeps a user's
containers running with nobody logged in.

**The Docker tab, databases and Logline read the engine's API**, on a socket podman has only once it
is turned on:

    systemctl --user enable --now podman.socket
    ~/serviceman-agent/bin/restart

Until then the machine runs programs in an image and offers no databases, and what a container
prints does not reach Logline: `podman logs serviceman-<name>` there has it. A docker service kept
as a folder is run by `docker compose`, which podman does not bring, and podman-compose does not
take its lines.

**An app there cannot take all of the machine's ports.** Beside each container of a rootless podman
runs a program that carries its network, `slirp4netns` with podman 4 and `pasta` with podman 5. It
holds a UDP port of the machine for every conversation of the container, a name lookup too, until
that has been silent for a while. With no limit one app can take all 28,232, and then nothing on the
machine looks up a name. So the agent puts a folder of its own, `bin.podman/`, first in the `PATH` of
its podman commands: a script there for each of the two sets a limit of open files, then runs the
machine's own.

|               | open files at most | a silent port comes back after                     | lookups a second it keeps up |
|---------------|--------------------|----------------------------------------------------|------------------------------|
| `slirp4netns` | 4,096              | 10 s after an answered lookup, 4 minutes otherwise | 400                          |
| `pasta`       | 16,384             | 3 minutes                                          | 130                          |

At its limit an app looks up no name and opens nothing new until older conversations of its own end;
the machine and the other apps go on. With `pasta` its visitors count too, 2,700 connections at once
at most. Containers on a network made with `podman network create` share one such program between
them, made with the first, and its limit; their visitors do not count.

An app that ran before the agent had this gets the limit at its next start; one on such a network,
once every container on it was stopped. A container you start yourself, by hand or in the Docker tab,
has none; by hand it is the same folder:

    PATH="$HOME/serviceman-agent/bin.podman:$PATH" podman run …

What each of these programs on the machine has open, and of how many:

    podman unshare sh -c 'for p in $(pgrep -x "slirp4netns|pasta|pasta.avx2"); do echo "$(cat /proc/$p/comm) has $(ls /proc/$p/fd | wc -l) open of $(awk "/open files/ {print \$5}" /proc/$p/limits)"; done'

The agent looks for docker and podman when it starts, and again each minute while the machine has
neither. A docker installed beside a podman is used from the agent's next start, and what ran in
podman goes on there unseen: stop those services first, or keep podman with
`SERVICEMAN_DOCKER=podman` in the agent's `env`.

### An image

```
docker build -f Dockerfile.agent -t serviceman-agent https://github.com/vbarbarosh/serviceman.git

docker run -d --name serviceman-agent --restart always \
    --network host \
    -v /var/run/docker.sock:/var/run/docker.sock \
    -v /:/host:ro -e SERVICEMAN_DIR=/host \
    -e SERVICEMAN_URL=https://serviceman.example.com \
    -e SERVICEMAN_TOKEN=0c0f…a91b \
    serviceman-agent
```

The image is the one file on `node:26-alpine`, with a docker client beside it. Three things
it needs from the machine: the **docker socket**, so it can run the containers it is asked
for; **`--network host`**, so it reaches those containers where docker publishes them, on the
loopback; and **`/` mounted read-only** with `SERVICEMAN_DIR=/host`, so the free space it
reports is the machine's and not the container's.

### From a copy of the repo

```
rsync -a --exclude node_modules --exclude .git ./ vps1:/opt/serviceman/
ssh vps1 /opt/serviceman/bin/serviceman-agent --url … --token …
```

## What the installer leaves on the machine

One folder, and everything about that machine's half is inside it — `/opt/serviceman-agent` as
root, `~/serviceman-agent` otherwise:

    agent.js       the agent, one file, node and nothing else
    agent.js.sig   the host's signature of it
    servermon.js   the machine's load every second, written and kept running by the agent
    env            where the host is, the token, and the host's public key. Mode 600.
    status.sock    where the agent answers bin/status; nothing is kept on disk to go stale
    logs/agent/    the agent's log, one file a day: logs/agent/20260823.txt
    logs/servermon/  servermon's, a JSON line a second, one file a day: logs/servermon/20260823.jsonl
    services/      everything the host asked this machine to install, a folder each
    bin.podman/    where its podman finds what carries a container's network, with a limit
    fence.py       makes the fence of a token's terminal; there once one was asked for
    ai_box_door.py  opens ai-box's boxes for one (fence.py)
    ai-box/        what those boxes keep, a folder for each token: their Claude sign-in too
    bin/install    puts it under systemd, or says how to run it. Safe to run again.
    bin/status     asks the agent what it is doing now: its link, its programs, its last error
    bin/restart    starts it again — what a line added to env needs to take
    bin/uninstall  stops it and takes it out of systemd
    README.md      the same, on the machine, for whoever finds it there

**Not root, it is kept up by your own systemd,** and the one install line does all it takes.
Your systemd runs only while you are logged in unless lingering is on, so `bin/install` turns
lingering on first, asking for the sudo password once when you may not do it alone. A shell
opened with `su` or `sudo` has no `XDG_RUNTIME_DIR`, so `systemctl --user` there finds no bus;
the scripts look for it at `/run/user/<uid>` themselves. With no sudo either, it says what to
run as root and writes no unit: `loginctl enable-linger <you>`, then `bin/install` again.

`status` is for the moment the host is the thing that cannot be reached:

```
serviceman-agent 1.0.0 built 2026-08-23T11:32:17.607Z
pid 203911, up 4h 12m
machine laptop
host http://serviceman:3001
link online as laptop, for 4h 11m
programs
  writer#1 pid 204338 /opt/serviceman-agent/services/apps/writer
refreshed 2026-08-23T15:46:03.118Z
```

**Everything the agent makes stays under that folder.** A program the host installs here lands
in `services/<name>.<suffix>`, one folder per service, and a path that would leave `services/`
is refused. So the machine
is left as it was found: `bin/uninstall`, `rm -rf` the folder, and nothing of serviceman is
anywhere else.

**Taking a machine out of the config deletes nothing on it.** The host tells the machine's agent
so, at once when it is online and at its next dial when it was away, and the agent does the
first of those two steps itself and never the second. It asks the root half, where there is
one, to take its unit away, stops, and runs `bin/uninstall`: the agent is out of systemd and
servermon is stopped. The folder stays as it was, `services/` with every app folder and its
`data/`, `logs/`, `env`. What the agent started goes on running, containers, programs and kept
terminals, as after any stop of the agent; its doors and forwards close with it. The last line
of its log says what was done and what was left:

    [agent_uninstall_ok] dir=/home/user/serviceman-agent root=false kept="the folder and everything in it: nothing is deleted" then="bin/uninstall stops the agent and takes it out of systemd"

What is left is yours to remove: stop what still runs there, then `rm -rf` the folder. To bring
the machine back instead, add it to the config again and run `bin/install` there, or the install
line with its new token: it dials in with its services' folders where they were. A machine
that added itself kept the token the host handed it; the agent sets that file aside as
`token.removed`, so the next start dials with the token it is started with, and the join token
joins the machine again. An agent the installer did not put there, the one file run by hand or
the image, only stops (`agent_uninstall_refused`), and what started it is left as it is.

## Newer agents find their way over

The agent says which build it is when it dials in, and this host knows the build it serves. When
they differ, the machine is asked to fetch the current one — it runs its own `bin/update`, which
is the same thing you would run there by hand.

That check runs when a machine dials in **and once a minute after that**, so a machine that has
been connected for a week hears about a newer agent too. A machine is asked again at most every
ten minutes: an update replaces the agent, so being asked twice for the same build means the
machine cannot update itself, and asking harder will not help.

    [remote_update_asked]     remote=laptop running=2026-08-20T09:11:02.318Z serving=2026-08-23T16:03:50.546Z
    [remote_update_refused]   remote=laptop reason="… is not here — this agent was not installed by the installer"
    [remote_update_not_taken] remote=laptop running=2026-08-20T09:11:02.318Z serving=2026-08-23T16:03:50.546Z asked=3

An agent that answers "started" and dials in again as the same build did not update, whatever it
said: each ask after that is `remote_update_not_taken`, and the machine's page says so under
Agent. An agent recent enough to know keeps what its `bin/update` printed in
`logs/update.log` and answers the next ask with it, as `remote_update_refused`.

`"agent_update": false` in the config leaves every machine as it is, to be updated by hand.

**A new agent is the host's or nothing.** The host signs the agent file with a key of its own
(`data/agent_sign.key`, made once) and serves the signature at `/api/v1/agent.js.sig` and the
public key at `/api/v1/agent.pub`. The installer writes that key into the machine's `env` as
`SERVICEMAN_HOST_KEY`, trusting the host it fetched the installer from, the same moment the
token was handed over. From then on the machine takes a new agent, over the link or through
`bin/update`, only when this host signed it, and refuses any other with
`remote_update_refused`. A machine's root half (`sudo bin/install-root`) runs a copy of the
agent file and of node that are root's alone, in `/usr/local/lib/serviceman-agent`, with the
host's key pinned beside them; when an update replaced the session's file, the root half takes
it as its copy only when the host signed it, then starts afresh. For the seconds that takes,
whatever the agent asks of its root half (a mount, a volume, the Security page) waits for the
new one, rather than calling the machine one with no root half. A machine installed before
this has no key yet: its next `bin/update` pins one, and `sudo bin/install-root` run once again
moves its root half to the copy.

## Keep it up

`bin/install` does it — the system's systemd when run as root, your own systemd otherwise, with
lingering so it survives a logout. It is written by the installer with the paths already in it,
and running it again is how you pick up an edited `env` or a replaced `agent.js`.

Where there is no systemd, it says what to run instead:

```
env $(cat /opt/serviceman-agent/env | xargs) /usr/bin/node /opt/serviceman-agent/agent.js
```

With the image, `--restart always` does the same thing.

## A kind of machine, not one machine

A machine carries tags — what it *is*, written by whoever runs serviceman:

```json
"remotes": [
    {"name": "vps1", "token": "0c0f…a91b", "tags": ["gpu", "eu"]},
    {"name": "vps2", "token": "7a1b…33cd", "tags": ["eu"]}
]
```

and a service asks for a kind of machine instead of a name:

```json
{"name": "grafana", "type": "docker", "remotes": ["#gpu"], "publish": {"host": "grafana.example.com", "port": 3000}, "image": "grafana/grafana:latest"}
```

`remotes` is still a list in the order it prefers, so `["vps1", "#eu"]` means *that machine if
it is up, otherwise anything in Europe*.

**A machine also says what it is.** The agent takes `--tag`, and what it says holds for as long
as its link does:

```
serviceman-agent --url … --token 0c0f…a91b --tag gpu
```

    [remote_online] remote=vps1 from=203.0.113.9 agent=1.0.0 tags=["eu","gpu"] machine=…

So a machine's tags come from two places: the config, which is the host's word and stands
whether the machine is up or not, and the machine itself, which is gone the moment it
disconnects. A machine written into the config holds a token of its own and is trusted with what
it says; a machine that **added itself** holds the fleet's join token, so it may only ever claim
what `join.tags_allowed` lists — on every link, not only the first.

Because a machine can say what it is at any time, a tag nothing carries **yet** is not a config
error. The boot says so instead, once per tag:

    [serviceman_tag_nowhere] tag=gpu service=grafana

which is also what a typo looks like — with the service reading *waiting for its machine* until
something answers.

## A machine that adds itself

The point of a tag is a machine you have not written down yet. One secret lets it join:

```json
"join": {"token": "0c0f…a91b", "tags_allowed": ["gpu", "eu"], "name_prefix": "auto-"}
```

```
serviceman-agent --url https://serviceman.example.com --token <the join token> --tag gpu
```

serviceman writes it into the config with a secret of its own, gives it the tags it was allowed
to claim, and it starts carrying every service that asks for `#gpu` — including services that
were waiting for a machine that did not exist when they were written.

    [remote_joined] remote=auto-box-17 machine=box-17 from=203.0.113.9 tags=["gpu"] refused=["secret"]

The line says what it claimed and what was dropped. **A tag in the config is a fact; a tag from
a machine is a claim** — only `tags_allowed` is honoured, because a machine that names its own
tags is choosing which of your work it receives.

**It is named after its name on the tailnet,** so one machine has one name in serviceman and in
Tailscale: `laptop.tail1234.ts.net` joins as `auto-laptop`, the prefix kept. Its agent
reads the name from `tailscale status` on that machine; a machine on no tailnet is named after
its hostname, as before. A name taken already gets six letters more, `auto-laptop-3f9a1c`.

The machine says which machine it is (`--machine`, the hostname by default), so the same box
coming back takes its own entry instead of leaving a dead one behind. That identity is worth
exactly as much as the join token: **whoever holds it can add a machine to your fleet and claim
the allowed tags.** Treat it as the password of the fleet, keep it out of images and shell
history, and leave `join` out of the config entirely when you do not need it — which is the
default.

## Run a service there

```json
{
    "name": "grafana",
    "type": "docker",
    "remote": "vps1",
    "publish": {"host": "grafana.example.com", "port": 3000},
    "image": "grafana/grafana:latest"
}
```

serviceman drives docker over the link — `run`, `start`, `stop`, `inspect`, `port`, `logs` —
and proxies the answers back through it. Everything else about a service works the way it does
here: the idle policy, the pool, the waiting page, and **Shell**, which
opens a stream to the docker socket over there and runs the exec through it.

A `shell` service names a remote the same way, and the agent runs the program as its own child.
Nothing is placed for you, and nothing moves on its own: a service runs where you write it.

## What the host knows about a remote

**Its page** opens from its row under **Machines**, with its head in a card: its icon, its name
and how it stands (`online`), what it is (its title, its system with its cores, its agent
or when it was last seen, a line each), **Shell** and **+ Service**, or **Install agent**
while it is away, and **⋯** for its Settings. Its tabs are in the card's
foot, six of them: **Overview**, **Services** (what it carries, the table of the Services page,
a row each that opens the service), **Databases** (the databases on it, a row each that opens its
page, and **+ New database here**), **Files**, **Logs**, **Settings**; the rest of what can be
done on it is under **More ▾**: **Configure**, **Docker**, **Firewall**, **Processes**, **Disks**,
**Packages**, **Vulnerabilities**, and **Install** while it is away. On a phone all of them stand
in one row that a finger moves, with no **More ▾**. While it is away, a red note
under the head says since when, the services it stops (**Affected**), and the line to run there
to see why (**Check**): `systemctl --user status serviceman-agent`, without `--user` where root runs the agent, and
both while serviceman has not heard from the machine since it started.

A machine only named so far, whose agent has not dialled in yet, is not one that went: its page
and every list say `Not connected`, in grey, and it is in no count of what is offline. Its
page has **Install** in the place of its **Overview** and opens on it, on the line to run there;
once the agent dials in, the page turns to its Overview by itself. How each machine's link stood
last is in `remotes_linked.json`, in the state folder, so a serviceman that starts again knows
the one from the other, and since when a machine is away.

**Settings** is a card a setting, two a row, each read until its **Edit**: **Name** (how the
services name it; its agent dials in under it), **Title** (how the pages name it), **Icon**
(how the pages draw it: a server, a laptop or a home computer), **Token**, as dots
with **Copy** and **Regenerate**, and **Boards**, a tick for each
[app board](config.md#app-boards) a browser on it opens, at an address like
`apps.localhost:3000`. **Edit** opens the card across its row, where it
stands, the others' Edit greyed; its foot says the change (`Server → Laptop`) and what Save
stops, with a **Cancel** and a **Save** of its own, which save that setting alone: the rest of the
machine's entry, its logs and its door among them, stays as it is. A new name is not saved while
a service, a forward, a mount, a board or a load test names the machine, and the foot says which;
saved, it takes along what the state folder keeps under the old one: what the machine is drawn as,
how its link stood last, its CVEs already seen, the tokens that see it, the databases and the
shared folders on it.
**Regenerate** opens Token with a new one. Its agent keeps the old one, and cannot dial in once the
new one is saved, until it is given it: with the line of its Install tab. **Remove**, apart at the
end, forgets the machine; what still names it is said there, and keeps it until it moves. It leaves the tokens that name it as well: a new machine
under its name is on none of them until you tick it there. What a machine is drawn as, a server
until set, is not in the config but in `remote_kinds.json`, in the state folder.

The page scrolls as one under serviceman's bar, the crumbs and the head with it. Once the head
is gone, it folds into a slim row docked at the top: the machine's icon and name (cut at 11rem,
the whole of it in its title), its state in a word, `CPU 23% Mem 41% Disk 62%`, its tabs, and the
range its charts show, the rates beside it once 10m is picked. Nothing under it moves when it
shows. A row too narrow for the tabs folds them into one button, the open tab's, whose menu has
them all. On a phone the slim row holds the name, the state and the numbers, with the range and
the rates on a row of their own, and no tabs. A tab picked in it opens at the top of the page,
the head over it again. **Files** scrolls with the page as well, the folder's rows in the one
scroll, and a file open in it takes the screen under the slim row. **Shell** fills the height
instead: the page stays still, its head on top, and the terminal scrolls inside. A service's
page folds the same way, its own numbers and tabs in its slim row; its Files scrolls with the
page, its Logs and Shell fill the height. It is `src/main/public/item_slim.js`. A window under
900 px wide, a phone or a tablet standing up, or one under 720 px tall has no room for a head and
a pane that fills the rest: there such a tab scrolls with the page too. The terminal takes the
screen once the head is gone, a service's lines at least the screen and longer as they grow. At
any size, while something is ticked, the folder's bar stays at the top of what scrolls the list,
under the slim row, with the note under it.

A phone, and a window under 500 px tall, has no room for the whole head over every tab: a
machine's stands on its Overview, a service's on the first of its tabs. Over the others the head
is one row: the name, the state in its word, the buttons, each its icon alone, and **⋯**, where a
machine then has **Service**. A tab picked there opens at the top of the page.

The agent says what the machine is when the link opens — hostname, cpu, memory, free disk,
docker's or podman's version, node version — and repeats the numbers that move every 5 seconds: among them
how busy its cores were, which is cpu use as top counts it, beside the load average, which
counts what waits on disk and network too and so is no share of the cores. They are
servermon's last line (below), read from its file: the agent measures nothing itself. While
servermon is off or silent (its last line older than 5 seconds) the numbers are none, and the
Overview and Health say so. This host
pings the agent every 30 seconds for the delay, and sends a megabyte there and back every ten
minutes for the speed. All of it is on the control page, and in `/api/v1/status`.

**Its name on the tailnet** stands beside the one serviceman gives it: in its row under
**Machines**, and on its page, under the name and in the **Machine** card, under **Addresses**. There
each address of the machine has a line of its own, named by the network it is on: `Tailnet`, `LAN`
(a private range), `Link-local` or `Public`. The agent asks the machine's own tailscale (`tailscale status`) at every hello; an agent
before 1.37 does not, and a machine on no tailnet shows none. The filter and the search in the
header find a machine by it as by its name.

What a machine says of itself is its own word, and is checked before it is kept. A hello whose
`resources` are of another shape (no cpu, a memory that is no number) is refused whole: the link
is closed, nothing of it is kept, and the machine stays as it was, away. Numbers of another
shape are left out and the link stays: the page shows none, where the last good ones would pass
for now. The log names the machine and the part, in `remote_link_error`, once a link each:
`reason=hello_shape part=resources.mem.total`, `reason=stats_shape part=stats.load`.

A machine's head says how it stands at a glance: how long it is up in its state (`online · up
41d 3h`), and its CPU, memory and disk (all its disks together) between its name and its
buttons. Each is the newest point of the head's own reading, its last ten minutes, with a small
chart of those ten minutes under it: 0 to 100%, faint dashed lines at 100% and 50%, a dot on the
newest point and a gap where the machine measured nothing. A value the newest seconds do not say
is `—`, never a number from minutes before. The head's one switch, at its top right corner, is
how often it reads, `1s · 2s · 5s`; the browser keeps it, the same for every machine, every 2
seconds at first, and on a narrow screen it takes a row of its own, over the charts. The
machine's page reads the head once a tick, on whichever of its tabs is open; a page in a browser
tab out of sight reads nothing, and reads at once when it is shown again. Nothing in the head
appears, vanishes or moves when History's span is picked. An agent before 1.32 has no ten
minutes: the head reads its hour every half minute, the rates disabled with its version said on
them. An agent before 1.9 keeps no charts, and its head shows a bar instead (amber from 80%, red
from 92%). While it is away, the head says how long it is down in its state (`offline · 3h
11m`) and the last numbers it said, dimmed, the ten minutes before it went charted in grey and
History's hour with them: serviceman reads every machine online, its ten minutes and its hour,
every half minute itself, its uptime with them, whether a page has it open or not, and keeps the
last answer for each. Its **Overview** tab
shows what no other tab of its page shows: its history, a card for the
machine (how long it is up, its temperature, its battery and
[its /dev/kvm](#devkvm-for-its-apps) and [its video card](#the-video-card-for-its-apps) among them,
while it is online, and [all its hardware](#its-hardware)), and its raw state folded away
at the end; a
machine away since before serviceman started has a line saying so there, and its raw state. What
has a tab
of its own is not said there again: the services on it are its **Services** tab, its agent (its
version, its link's latency and speed with **Test**, its node, the user it runs as, its root agent) and its
updates are its **Configure** tab, its logs its **Logs** tab.
It is `src/main/public/remote_overview.js`.

**History** is the machine's charts: CPU, memory, the space on all its disks together (as the remotes list counts it, and as the Disk in its head), disk I/O, network, open tcp
connections and ping, over the span picked in History's own head, at its right end, `10m · 1h ·
24h · 7d · 30d`, and said beside its title: the last ten minutes, hour, day, week or month. They
stand four a row where the window has room, CPU's as wide as two. The
browser keeps the span, the same for every machine, from 10m at first. At 10m History draws the
head's own reading; a longer span is History's own, read every half minute. Each chart's number
is the newest point of the head's reading at every span, so the head and History say one number,
and both move at the head's rate. The agent keeps the numbers on
its own disk, under `metrics/` in its folder, whether serviceman is there or not: a line every
30 seconds made from servermon's lines of that half minute, for two days, and five-minute averages for 90 days, a few megabytes at most. Ping is
the time from each of its beats to serviceman's answer. **10m** is servermon's own lines, a
point a second, nothing averaged, with the last beat's ping held for each second until the next
(none once 30 seconds pass with no beat); the page reads it at the rate picked, and serviceman
asks the agent only for the seconds after the last point it keeps, so a read carries only the
seconds since the one before. The longer spans are read every half minute, all of them from
`GET /api/v1/remotes/<name>/metrics?range=10m|1h|24h|7d|30d`, which asks the agent and keeps
nothing but the last answer for each range: that answer is shown while the machine is offline,
marked with the time it was read. A refresh does not dim the charts; another span picked dims
History's, until it comes; the head's stay as they are. A machine slow to answer keeps the charts shown, with why
beside History. The minutes a machine was off
are a gap in its lines. The cursor runs through every chart at once, so a spike in one is read
against the others. An agent before 1.9 has no charts, and the pane leads to its update; one
before 1.32 has no 10m, and History's span says so.

**GPU** is charted beside CPU on a machine whose video card says how busy it is; of several cards it
is the busiest. With it the charts are eight, all of one width where four stand in a row. servermon
reads it where the card's driver says it:

| Card        | Where its load is read                                                                          |
|-------------|-------------------------------------------------------------------------------------------------|
| AMD         | `/sys/class/drm/card*/device/gpu_busy_percent`                                                  |
| Intel, i915 | The time it stood idle: `/sys/class/drm/card*/power/rc6_residency_ms`                           |
| Intel, xe   | The same of each of its parts: `/sys/class/drm/card*/device/tile*/gt*/gtidle/idle_residency_ms` |
| NVIDIA      | `nvidia-smi --query-gpu=utilization.gpu`, while anything has the card open; 0 while nothing has |

Asking a card wakes it, so one that sleeps is 0% and is not asked. One that may fall asleep (its
`device/power/control` says `auto`) is left alone between two answers for as long as that takes, its
`autosuspend_delay_ms` and a quarter more, 11 seconds for NVIDIA's, and the chart holds the last
answer until then. `nvidia-smi` is a program started for each answer, so it runs for a fiftieth of
the time at most. A card whose driver says nothing, as a virtual machine's, has no chart, and
neither has a machine whose agent is from before it.

Each chart says its scale on its lines, inside it: the top and the middle under dashed lines at
its left, drawn over the lines with a halo of the card's colour, so the words read where a line
runs through them and the line shows on around them. A share's top is 100%; the rest's is the
highest point rounded up to 1, 2 or 5 of its order, a rate's in the unit it is said in: `20MB/s`,
where 20,000,000 bytes said in mebibytes read `19.1MB/s`. Under the chart are its start and its
end (`now`, or when the machine went), and between them round times with faint guides up
through the lines, `18:00 · Nov 26 · 06:00`, as many as its width has room for; one that would
touch the start or the end gives way with its guide. The start of 24 hours says its day,
`Nov 25 12:02`, so a machine away since 08:50 reads from `Nov 25 08:50` to `08:50`; an hour of
another day says its day at both ends, a week or a month days alone. The time pointed at is a
tag over them, and the times it would touch give way while it is there. It is
`src/main/public/chart_scale_of.js` and `chart_times_of.js`.

**Uptime** is in the head, after Disk: `Uptime, 30 days`, its share of those days (`99.9%`)
and how long it was down (`down 4m`), and under them a dot a day for the last 30, 4 px wide and
2 px apart: green when servermon wrote a line every second of it, orange from 99%, red below,
grey for the days before servermon came. A head too narrow for it beside the charts gives it a
row of its own under them, the dots spread across it. A gap of more than 10 seconds between
two lines is a stretch the machine was down; a dot pointed at, focused or tapped says, in a box
under it, its day, its share and its longest stretches, in the machine's own time zone, each with why,
told from the lines on both sides of it:

| Why              | What the lines say                                                     |
|------------------|------------------------------------------------------------------------|
| `Reboot`         | The one after it has another boot time.                                |
| `Sleep`          | The time slept since the boot grew by more than half of it.            |
| `Out of memory`  | Tasks waited for memory more than half of the 10 seconds up to a line. |
| `Disk overload`  | They waited so for the disk, and more than for the CPU.                |
| `CPU overload`   | They waited so for the CPU.                                            |
| `servermon down` | The one after it is a new servermon's: the one before had ended.       |
| `Unknown`        | None of these.                                                         |
| `No data`        | There is none after it yet.                                            |

An older agent says `Down or asleep` of every stretch on one boot. Once
updated, it counts the days servermon still keeps again and gives those stretches their reasons;
on a machine that has slept since, they keep the old words, for their lines do not say when it slept.

The agent counts the lines itself and reads each byte of them once: a
finished day when it first meets it (the time and boot at the start of each line, about 170 ms
for a day's 50 MB), today from where the last count stopped, every minute. The count is kept
in `metrics/uptime.json`, 90 days, longer than servermon keeps its files. The page reads it from
`GET /api/v1/remotes/<name>/uptime?days=30` when it opens and every minute after, serviceman every
half minute itself, with the charts, and shows the last answer while the machine is offline, the
day it went red, its box saying since when
nothing was heard from its agent. An agent before 1.22 has none: the head says `Agent too old`,
and Configure updates it.

**servermon** is the one thing that reads the machine, second by second, and the night it
stopped answering is in it too: CPU and steal, load, memory and swap, how long tasks waited for
the CPU, memory and disk, every disk's space (a ZFS pool counted once: its folders' used space
and the pool's free room), busy time and bytes read and written, network in,
out, drops and errors, how busy each video card is, open and half-open tcp connections, connections refused at a full queue,
the conntrack table, temperature, battery, and pings to the gateway and to two internet hosts,
each line starting with its time and the machine's boot time, and saying how long the machine has
slept since then; the first line of a servermon says why the agent started it. One JSON line a second into `logs/servermon/<yyyymmdd>.jsonl` beside the agent,
30 days kept, read on the machine with `tail` and `jq`. It is `src/servermon/servermon.js`, one
file with node and nothing else; the agent writes it into its folder and starts it on its own,
so a restart or an update of the agent leaves it running, and finds it again by its command
line. The agent looks every minute: one that is gone, an older text, or one silent for half a
minute is started again
(`servermon_begin`). `bin/uninstall` stops it. It runs wherever the agent keeps a log folder:
the install line, the lines of **Manual**, `bin/serviceman-agent` and the
agent's docker image all give it one. An agent
with `SERVICEMAN_LOG_DIR` unset or `none` has no servermon and so no numbers; `bin/status`, the
Overview and Health say so.

One more thing its page reads on the spot and keeps nowhere. **Processes** is every process
on that machine, as the tree it is: each one under the one that started it. It starts with the
first level open, and the mark before a process opens the ones it started, or closes them. A
click on its row opens its own page: its full command, what started it, what it started, and
every number. Typing in its box keeps the processes whose command, user or pid match, with the ones
above them dimmed so each keeps its place in the tree; **List** lists them heaviest CPU first
instead, and a column's header sorts by it, RSS for the heaviest in memory. It is `ps` run over there
when the pane opens, when **Refresh** is pressed, and every five seconds while the page is looked at;
the rows under the pointer stay where they are, and the numbers in them go on. The ports it listens
on are in the **Firewall** tab, below.

**Disks** is every filesystem mounted there, from `df`, and **Disk usage** counts
where a disk's space went: its folders, biggest first, each with its share of what the disk
uses, and a click on one opens the folders inside it. It is `du -x` run over there, on that disk
alone, when asked: a minute on a big disk. That one walk reads every folder, and the machine keeps
what it found in each for an hour after it was last asked for: a folder opened then, or while
the walk goes on once it has been through it, opens at once, a folder under 16 MiB in a moment
(it is counted again, which takes no longer). The count says when it was made, and **Refresh**
walks the disk anew. Where the same disk is mounted again inside the
folder on its own (a btrfs subvolume such as `/home`, which `du -x` stops at), that part is
counted too and added where it sits. While it runs, the folders already counted show at
once and can be opened, with a clock, a bar of what has been found so far, and the folders still
to come. It is counted as root where the machine has the agent's root half, and every folder is
seen; without one it runs as the agent's user, and the tree still adds up to what the disk
uses: a folder it could not read says so, docker's folder and the journal's take the size
docker and journald say they keep, and on btrfs, docker's layers (subvolumes `du -x` does not go
into) take the size docker says. **Deleted, still open** is what files deleted while a
program still holds them open take on that disk, found through the programs' open files and
named by program: every program as root, only the agent's user's own without. **Other** is the rest, and says only what is known of it: the folders that could not be read,
and on btrfs that subvolumes mounted nowhere (snapshots) are not gone into. Above the tree, for
`/`, what docker and the system journal say they keep.

What fills a disk is often one file, so the biggest files of a folder stand in the tree by name,
among its folders, the smaller ones as one row. A click on a file opens it in **Files**, ticked in
its folder, to be looked at, moved or deleted; the mark at the end of a folder's row opens the
folder there. Back comes to the tree as it was left, and what was removed meanwhile is marked
`deleted`.

**Packages** is every package dpkg has installed there, read the same way: its version, its
size, whether it was installed by hand or came along as another package's need, and — from
`apt-get -s full-upgrade`, a dry run that needs no root — the version an upgrade would bring, marked
when it comes from a security archive. Held and half-installed packages say so. The dry run
reads the lists the last `apt-get update` left, so "to update" is as fresh as those; the
Configure tab installs them.

An upgrade can restart Docker, and Docker does not bring back every container it stopped.
Before it starts, serviceman notes the containers that run; once it is over, it waits for
Docker to answer and starts again each one that is not running. What cannot start is named at
the end of the upgrade's lines, with Docker's reason, and on the Health page.

## Its updates

A machine's **Configure** tab says what apt has waiting, and **Install** runs what a person
types to bring a machine up to date:

    apt-get update && apt-get -y full-upgrade && snap refresh

`full-upgrade` installs an update that brings a new package with it, a new kernel's above all,
and removes a package where an update cannot go in beside it; it answers apt's questions as a
person would and keeps every config file you changed. `snap refresh` runs only where the
machine has snap (`/usr/bin/snap`), and only once apt went well; a machine without it, a Debian
or a container, is upgraded by apt alone. Every line apt and snap print is shown while they
run; **Cancel** stops them. A root agent runs `apt-get` and `snap`; one that runs as a user runs
`sudo -n apt-get` and `sudo -n /usr/bin/snap`, so sudo on that machine has to let both without
a password: where it lets apt-get alone, apt's updates go in and Install ends failed at
`snap refresh`, with sudo's reason. The agent's `--apt` and `--snap` name other commands.

What is waiting is counted by apt, with the same full upgrade as a dry run, so a machine just
upgraded says nothing waits; it is counted again whenever what is installed, or what apt
knows of, changes. Ubuntu's own count, on its login banner, is larger: it counts what apt keeps
back too. What apt keeps back, mostly phased updates Ubuntu hands out to a few machines at a
time, is shown apart as **Held**: it is not waiting on you, and Install does not count it.
Snaps are in no count: snapd refreshes them by itself a few times a day, and Install's
`snap refresh` catches up the rest.

The count is as fresh as apt's package lists: an update published after the last
`apt-get update` is in no count until the lists are fetched again. The root half fetches them
itself once they are older than 6 hours (looking every ten minutes; after a fetch that failed,
an hour later), and marks a fetch that went well as apt marks its daily one, in
`/var/lib/apt/periodic/update-success-stamp`. A machine with no root half, or whose fetch
fails, keeps lists as old as the last fetch: once they are older than 2 days, Health, the
Security page, its Configure tab and the rows of **Updates** no
longer say **up to date** there but **stale lists**. Its Configure tab says when
the lists were fetched, and **Install** there fetches them first in any case, also where nothing is
counted.

**Updates**, at the top of **Machines**, opens a page of its own, `/remotes/updates`: a row per
machine with what apt has waiting there (`12 to install, 3 security`, `up to date`, `Restart
required`, `stale lists`, `offline`), its system, how many packages are held back and how
long ago its lists were fetched, with a filter of its own and chips (To install, Up to
date, Issues, Offline). Every machine with something to install is ticked at first, and each
can be unticked, or several at once by a rectangle dragged over their rows, as in Files; one that
Install cannot take has a dashed box, and what helps there instead
stands at the end of its row: **Restart…**, or **Configure**, whose Install
fetches the lists first. **Install** does on every machine ticked what it does on one. They all
start at once, each its own apt, and the page shows a row each for how it goes and what apt said
last; a row opens the machine's Configure tab with every line. The machine serviceman itself
runs on waits until the others end, then runs alone: an upgrade of Docker there restarts
serviceman in the middle of it. serviceman finds that machine by its own container in the
machine's `docker ps`, as its last Security look found it before Install, so its row says
**last**, and again when Install is pressed. **Cancel** stops what runs and what
waits; once every row has ended, **Back** shows the page as it opens. The runs are
serviceman's, not the page's: a page left stops nothing, and Updates shows them again when
opened.

While serviceman is not answering, a restart most often, **Install** waits for it, and the list
says so. A press it never answered is looked into once it is back: the install is shown if it
began, and **Not started** is said, with **Install** to press again, if it did not. serviceman
keeps no install over a restart of its own, as the upgrade of Docker on its machine makes: the
rows it was following stay as last seen, **unknown**, and each machine's Configure tab says
what it has now. A machine's own **Install**, on its Configure tab, waits and looks the same
way.

After an upgrade, every container that ran before it runs again: the ones Docker does not bring
back, serviceman starts. A machine that wants a restart says so, with **Restart…** beside
it ([A restart from the page](#a-restart-from-the-page)); nothing restarts it by itself.

The calls, for a script: `POST /api/v1/apt-upgrade` with `{"remotes": ["vps1", "vps2"]}`
starts them and answers which started, which waits (`held`) and which were left out and why;
`GET /api/v1/apt-upgrade` is a row per machine; `POST /api/v1/apt-cancel` stops them. One
machine's are the Packages module's: `POST /api/v1/remotes/<name>/packages/upgrade` starts it
and answers the stream of its lines, `{stream, url}`, read at `url` as it goes; `GET` at the
same address is where it stands, and `POST …/packages/cancel` stops it.

## A restart from the page

Every machine with a root half has **Restart…** on its **Configure** tab, whether anything
there waits for a restart or not. A machine whose fixed kernel waits for one is a red card on
Health too, and one whose installed update wants one says so on Updates: each has the same
button. It asks first, on a page under the one it was pressed on
(`/health/restart/<name>`, `/remotes/updates/restart/<name>`,
`/remotes/<name>/configure/restart`), with what serviceman reads of the machine as the page
opens: why, how long its last restart kept it away (its uptime), what comes back by itself (its
agent, the containers whose restart policy is `always` or `unless-stopped`, the ones of
serviceman's services), what ends (containers with no policy, `on-failure` ones unless they
ended with an error, kept terminals, whatever nothing starts at boot), and whether serviceman
itself runs there, which then goes away with it. **Restart** asks the machine's root half,
which answers, then runs `systemctl reboot` (or `shutdown -r now`) a second later; a machine with
no root half has the line that gives it one in the button's place, and how to do it by hand.

The card follows it: going down, restarting, back after how long, then a Security look at once,
so the card goes as soon as the fixed kernel runs. One machine restarts at a time, the next button
greyed until the last machine is back, so two that serve the same thing are never down together. A
machine still up on the same boot three minutes on, or not back in ten, is said so on the card,
in red; a link that drops on its own is no restart.

`GET /api/v1/remotes/<name>/restart` is what that page says, with `refused` the reason a restart
cannot be asked now; `POST` at the same address asks for it and answers once the machine said it
is going down. Where the restart stands is the status's `remotes[].restart`, `{phase, asked_at,
by, down_at, back_at, ended_at, error}`, `phase` one of `asking`, `going`, `down`, `back`, `done`
and `error`. The owner's token alone may ask it.

## Its ports and its firewall

The **Firewall** tab of a remote is what the machine listens on and what its firewall, ufw,
lets through. (It was two tabs, Ports and Firewall; an old `/ports` address opens it.)

**The ports** are everything the machine is listening on — tcp and udp, v4 and v6 — with what
is holding each socket, one row per port and holder, read with `ss` when the tab opens and when
**Refresh** is pressed. Each says who its address lets reach it: the internet (a public
address, or every address of a machine that has a public one), a network (a private range,
link-local, or the tailnet's `100.64.0.0/10`), or this machine only (loopback). Beside it, what
the firewall does to it: `allowed` or `blocked`, by a rule or by default; while the firewall is off,
what it will do `once on`. ufw goes by the first rule that matches, so that is
the rule named; a rule for one source only is said beside it (`blocked by default,
except 10.0.0.0/8`). **Allow** on a row adds a rule for that port; **Close** takes away the rule
that let it in, with Undo. The tiles count what actually gets through: a port the firewall
keeps out is counted as kept out, however open its address. A port Docker publishes is let in by
Docker's own rules, which come before ufw's, so it is `open, bypasses ufw` whatever ufw says, on or off,
with no Allow or Close beside it: publishing it on `127.0.0.1` or the tailnet address, in its
`docker run` or compose file, is what closes it. A firewall in front of the machine (a cloud's
security group) is not seen from here; the Security page knocks from outside and sees it.

`ss` names the holder of a socket only to whoever may read that socket, and the agent in a
person's session may read its own and no others — so the port list is asked of the machine's
root half where it has one, and every daemon on it is named. A machine with no root half, or
one whose root half is older than this, answers as the session agent: the same ports, with the
**Process** column filled in for its own and empty for the rest.

**The rules** are ufw's own, on or off: its defaults while it is on, **New rule** to add one, and **Delete** to
take one out, with Undo that puts it back at its old place. A new rule is asked on a page of its
own, `/remotes/<name>/firewall/rules/new`: what it does, which port, from where, with the ufw
command it comes to under it, and a word in red when that shuts ssh. A rule that lets ssh in is
asked for before the firewall goes on without one; serviceman itself is never shut out, since
its agent dials out.
ufw runs as root: in the machine's root half where it has one, else as `sudo -n ufw`, which
needs a sudoers line naming ufw. A machine without ufw says so; a root half older than the
firewall says it is updating. The module is `modules/firewall`, and its README has the API.

## Its security

The **Security** page, on Home beside Health, says what each machine leaves open to harm.
It opens with its table card: a row per machine, a column per check, each cell a pill, red
where something is to be mended, orange where it wants a look, grey where there is nothing to
say; a find box and the chips **All**, **Critical** and **Warnings** narrow it. A click on a row
opens a page of what was found on that machine, `/security/<name>`: what stands behind each
check, and a button that mends it where the machine's root half can (below), else one that opens
the tab of the machine's page that does.
Each machine is looked over once an hour, as soon as it connects, and on **Check**, which
looks at every connected machine at once. A machine that is away keeps its last look, faded.
Health has a Security column that leads there; nothing here counts as a problem.

| Check                | Red or orange when                                                                                          |
|----------------------|-------------------------------------------------------------------------------------------------------------|
| Open ports           | Red: a database, cache or queue port the internet gets to (5432, 3306, 6379, 27017, 9200, Docker's API…); orange: any other, but ssh, 80 and 443, and tailscale's and WireGuard's own. |
| Firewall             | ufw is installed and off.                                                                                   |
| SSH                  | Red: sshd takes passwords (`PasswordAuthentication`, or keyboard-interactive with PAM).                     |
| Updates              | Security updates wait, or the machine wants a restart after an upgrade.                                     |
| Auto updates         | unattended-upgrades is not installed, or apt is not told to run it.                                         |
| Release              | Red: the release's standard support has ended; orange: it ends within half a year.                          |
| Vulnerabilities      | Red: a critical CVE hits it and its fix is out (install the updates, or restart into the fixed kernel); orange: one hits it with no fix out yet. [Below](#its-vulnerabilities). |

**What the internet gets to** is knocked, not guessed: serviceman connects to every tcp port the
machine listens on, at its public address, and drops the connection at once, sending nothing. A
port that answers is open, whatever the machine's own firewall says; one that does not answer
is kept out on the way, by the machine's firewall or by one in front of it, which the page says
when the machine's own view has it open. The public address is one of the machine's own, or the
one its agent dials in from when that is public (a cloud machine whose public address is on none
of its interfaces). The machine serviceman runs on is not knocked: a knock from it on itself
does not come from outside. Where nobody knocks, the machine's own view decides, as the Firewall
tab draws it, Docker's published ports included; udp is never knocked.

**What the agent reads,** and never changes: sshd's settings as `sshd -T` says them, and the
failed sign-in tries of the last day in its journal (a wrong password, an unknown user, no key;
counted as lines, from how many addresses), and, where sshd takes passwords, who signed in over
the last 30 days and how, by key or by password, all through the root half where the machine has
one; without one, the agent reads sshd's files where it may, and says which it may not
(Ubuntu's cloud images keep `sshd_config.d` root's alone). The release and the end of its
support, from `/etc/os-release` and the machine's own `distro-info` list; whether
unattended-upgrades is installed and `APT::Periodic::Unattended-Upgrade` set; the containers
Docker runs and the ports they publish. An agent from before 1.29.0 says none of it, and its
row says so until it updates. A part an agent's answer lacks, or holds as something else than
the check reads, is grey, **unknown**, and says why; nothing is guessed from it.

**What a click mends,** through the machine's root half, the button saying what it does while
it does it, the check as the look after it finds it:

| Button                 | What it does                                                                                       |
|------------------------|----------------------------------------------------------------------------------------------------|
| Disable passwords      | Writes `PasswordAuthentication no` and `KbdInteractiveAuthentication no` to `/etc/ssh/sshd_config.d/00-no-passwords.conf`, the first file sshd reads there, so it holds over a cloud image's `yes` without editing it; checks it with `sshd -t`, reloads ssh (`systemctl try-reload-or-restart`, ssh or sshd), and asks `sshd -T` whether passwords are off now. A file sshd refuses, or one that changes nothing (a `yes` above sshd_config's Include), is taken out again, and ssh goes on as it was. Sessions open stay open. Where someone signed in by password in the last 30 days and never by key, it asks first: ssh shuts them out, and the machine's Shell, over the agent's link, does not. |
| Allow passwords        | Shown where that file is what turned passwords off: takes it away and reloads ssh.                 |
| Enable (Auto updates)  | Installs unattended-upgrades where it is missing (apt's lists fetched first), and sets `APT::Periodic::Update-Package-Lists` and `APT::Periodic::Unattended-Upgrade` to `"1"` in `/etc/apt/apt.conf.d/20auto-upgrades`, the rest of that file kept; apt-config says whether it holds. |

A machine with no root half, or an agent from before 1.30.0, has no button: its check says how
to do it by hand and opens the tab that does.

`GET /api/v1/security` is the page as JSON; `POST /api/v1/security/check` is **Check**, and
answers the machines being looked at; `POST /api/v1/security/mend` `{"remote", "mend"}`
(`ssh_passwords_off`, `ssh_passwords_on`, `auto_updates_on`) is a click, one at a time a
machine, and answers once the machine has been looked at again.

## Its hardware

Under its first blocks, **System** and **Addresses**, the **Machine** card of a machine's **Overview** tells all of its
hardware, a block for each part. **Copy** in the card's head takes all of it as text, those two
and the folded lists too, to paste into a question or a bug report. A block with nothing to say is not
there: a rented machine has no battery, a Raspberry Pi no PCI.

| Block           | What it says                                                                  | Where the agent reads it |
|-----------------|-------------------------------------------------------------------------------|--------------------------|
| **Processor**   | Model, cores and threads, speed, cache, instruction sets, virtualization, governor, microcode; that the machine is a virtual one. | `/proc/cpuinfo`, `/sys/devices/system/cpu` |
| **Memory**      | How much; each module's size, kind, speed, maker, part number and slot; slots used, ECC, swap. | `/proc/meminfo`, `/proc/swaps`, the table of the BIOS as udev keeps it (`/run/udev/data/+dmi:id`, systemd 246 or newer) |
| **GPU**         | Name, memory, driver, link, VBIOS, the screens on it; that it is asleep.      | `/sys/bus/pci/devices`, `/sys/class/drm`; NVIDIA's memory from `nvidia-smi` |
| **Motherboard** | Computer, board, chassis, chipset, BIOS, UEFI and Secure Boot, TPM.           | `/sys/class/dmi/id`, `/sys/firmware`, `/proc/device-tree/model` |
| **Disks**       | Each disk's model, size, kind, how it is attached, firmware; each raid and how many disks it misses. | `/sys/block` |
| **Network**     | Each card, its driver, whether it is up and how fast.                         | `/sys/class/net` |
| **Sound**       | Each card and its chip.                                                       | `/proc/asound/cards`, `/sys/class/sound` |
| **Battery**     | Model, its health (what it holds of what it held new), cycles.                | `/sys/class/power_supply` |
| **USB**, **PCI** | Everything on them, folded: a row with their count, which a press opens.     | `/sys/bus/usb/devices`, `/sys/bus/pci/devices` |

Names of what is on PCI come from the machine's `pci.ids`, or from udev where it has none; with neither
the card shows the numbers.

It is read as the agent's user, with no root, and nothing is started for it but `nvidia-smi`. What names
this one machine is never read: no serial number, no UUID, no asset tag, no address of a network card. And
what sleeps is not woken: of a video card at rest its link is not asked, nor `nvidia-smi` anything.

It is read when the Overview opens and when the machine comes back, by
`GET /api/v1/remotes/<name>/hardware`, the owner's alone, and is in no beat and not in the status.
serviceman keeps the last answer in memory, and the card shows it while the machine is away. An older agent
has none, and the card leads to its update.

## /dev/kvm for its apps

A program that emulates a phone or a computer wants the processor's virtualization, `/dev/kvm`, and
an app run in an image is given it where its settings ask
([A device of the machine](config.md#a-device-of-the-machine)). The machine's **Overview** says how it
stands, under **Virtualization** in the card **Machine**, and `GET /api/v1/status` the same in
`remotes[].machine.devices`:

| The page            | The status               | What it means                                                                                                          |
|---------------------|--------------------------|------------------------------------------------------------------------------------------------------------------------|
| `/dev/kvm` enabled  | `{"/dev/kvm": "open"}`   | A program in a container here can use it.                                                                              |
| `/dev/kvm` disabled | `{"/dev/kvm": "closed"}` | It is there, and a program could not open it.                                                                          |
| none                | `{}`                     | The machine has none: a VPS whose host keeps it to itself, or a computer with virtualization switched off in its BIOS. |
| nothing             | `null`                   | Its agent is from before this, and updates itself.                                                                     |

The agent tries it, with every beat: it opens the device to read and write, as the user it runs as,
which is who an app runs as. Under docker it is open too where the device's group may read and write
it, since docker gives the app that group. So what is opened or closed on the machine, by a press or
by hand, is on the page and in the status with the next beat, and nothing is restarted for it. A
machine with neither docker nor podman runs no container, and its page says nothing of it.

**Enable** opens a closed one, where the machine has its agent's root half (`sudo bin/install-root`):
the root half writes a rule for udev, the part of linux that makes the files in `/dev`, to
`/etc/udev/rules.d/90-serviceman-kvm.rules`,

    KERNEL=="kvm", SUBSYSTEM=="misc", OWNER="user", OPTIONS+="static_node=kvm"

with the name of the user the agent runs as, and has udev read it and look at the device again:

    udevadm control --reload
    udevadm trigger --name-match=kvm

The device is that user's from then on, at once and after every restart of the machine. It is not
done by putting the user into the group `kvm`: what runs already, the agent first, would not know of
its new group until it is started again. A rule that changes nothing is taken out again, and the page
says what udev said. **Manual**, beside it, has the same as three lines for the machine's Shell, and
is all there is where the machine has no root half. To close it again, on the machine:

    sudo rm /etc/udev/rules.d/90-serviceman-kvm.rules
    sudo udevadm control --reload
    sudo chown root /dev/kvm

The press is `POST /api/v1/remotes/<name>/devices/open` `{"device": "/dev/kvm"}`, the owner's alone,
and answers `{"remote", "devices"}` once the agent could open it.

## The video card for its apps

An app that computes may be given the machine's video card ([The video card](config.md#the-video-card)),
and starts without it where there is none. The machine's **Overview** says how it stands by its nodes,
under **GPU** in the card **Machine**, and `GET /api/v1/status` in `remotes[].machine.devices`:

| The page                                                                                | The status          | What it means |
|-----------------------------------------------------------------------------------------|---------------------|---------------|
| `/dev/dri/renderD128` enabled, `/dev/kfd` enabled                                       | `{"gpu": "open"}`   | An app here can compute on it, by AMD's ROCm too. |
| `/dev/dri/renderD128` enabled, `/dev/kfd` ROCm, disabled                                | `{"gpu": "open"}`   | It can, but not by ROCm. |
| `/dev/dri/renderD128` disabled                                                          | `{"gpu": "closed"}` | It is there, and an app could not open it. |
| `nvidia.com/gpu=all` Available                                                          | `{"gpu": "open"}`   | An app here can compute on its NVIDIA card. |
| `nvidia.com/gpu=all` NVIDIA Container Toolkit missing, or another state                 | `{"gpu": "closed"}` | It has an NVIDIA card, and something keeps it from an app ([An NVIDIA card](#an-nvidia-card)). |
| none                                                                                    | `{"gpu": "none"}`   | The machine has none, or a virtual machine's, which draws on the processor. |
| nothing                                                                                 | no `gpu`            | Its agent is from before this, and updates itself. |

Beside it `remotes[].machine.gpu_nodes` has each node and how it stands, `{"/dev/dri/renderD128":
"open", "/dev/kfd": "closed"}`, `{}` for no card. With one open and another closed the machine is open.

The agent looks with every beat, as at `/dev/kvm`, but it reads who may open a node and never opens one:
opening a card wakes it when it sleeps, and asked every few seconds the second card of a laptop would
never sleep again. Under docker a node is open too where its group may read and write it.

**Enable** writes one file for the cards and for ROCm's node, `/etc/udev/rules.d/90-serviceman-card.rules`,

    KERNEL=="renderD*", SUBSYSTEM=="drm", OWNER="user"
    KERNEL=="kfd", SUBSYSTEM=="kfd", OWNER="user"

and has udev read it and look at them again:

    udevadm control --reload
    udevadm trigger --subsystem-match=drm --subsystem-match=kfd --sysname-match='renderD*' --sysname-match=kfd

The rest is as with `/dev/kvm`: it needs the root half, **Manual** has the same lines, and it stays open
after a restart. An app that runs has the card from its next start on. To close it again, on the machine,
the last line without `/dev/kfd` where there is none:

    sudo rm /etc/udev/rules.d/90-serviceman-card.rules
    sudo udevadm control --reload
    sudo chown root /dev/dri/renderD* /dev/kfd

The press is `POST /api/v1/remotes/<name>/devices/open` `{"device": "gpu"}`.

### An NVIDIA card

A container computes on a card with NVIDIA's own driver by the driver's nodes and its libraries, of the
same version. A file on the machine lists them, in a form docker and podman read (CDI), and NVIDIA's
Container Toolkit writes it. The page says how the card stands, with the lines that mend it under
**Manual**, and `remotes[].machine.nvidia_lacks` in the status what it lacks, `null` for no such card.

| The page                                  | The status  | What it means |
|-------------------------------------------|-------------|---------------|
| Available                                 | `""`        | An app that asks for the card is given it. |
| NVIDIA Container Toolkit missing          | `"toolkit"` | docker or podman finds no such file here: the toolkit is not installed, or wrote none. An app that asks for the card starts without it. |
| CDI file outdated                         | `"file"`    | The file is for another version of the driver than the one that runs, or a library it lists is gone: no container would start with it. After an update of the driver, restart the machine first. |
| CDI disabled                              | `"cdi"`     | The file is good, and docker is not told to read it. From 28.3 on it reads it by itself. The lines restart docker, which stops what runs in it. |
| Docker 25 required, Podman 4.1 required   | `"engine"`  | The one here knows nothing of such files. No line of the page mends that. |

The toolkit is installed once: it writes the file again with each new driver. The lines are NVIDIA's, for
Ubuntu and Debian, and [NVIDIA's guide](https://docs.nvidia.com/datacenter/cloud-native/container-toolkit/latest/install-guide.html)
has the others. To see that it works, on the machine:

    podman run --rm --device nvidia.com/gpu=all ubuntu nvidia-smi -L
    docker run --rm --device nvidia.com/gpu=all ubuntu nvidia-smi -L

Each card has a line there. Where the page still says another state:

    ls -l /etc/cdi /var/run/cdi

- The toolkit writes `/var/run/cdi/nvidia.yaml`. podman 5.1 to 5.5 reads `/etc/cdi` alone, so the lines for
  podman link it there.
- Of two folders the second wins, whatever is in the first, and with two files for the card in one folder
  neither is taken.
- The file the toolkit 1.20.2 writes starts no container of a podman without root, by NVIDIA's own word,
  and the page calls it outdated: a newer toolkit writes another.

The agent reads the file with every beat, and never the card. It asks docker what it reads when it dials
in, right before an app with the card starts, and each minute while it is docker that lacks something.

## Its vulnerabilities

The **Vulnerabilities** column of the Security page, and the **Vulnerabilities** tab of a
machine, say which of Ubuntu's critical CVEs hit it, as Ubuntu's own list says them: what each
hits (the kernel, or a package), its score, what mends it, and which are new. A machine that is
not Ubuntu is grey, **Ubuntu only**.

Every hour, with the rest of the Security look, the machine's agent says its release, the kernel
it runs and the version of each package dpkg has installed (dpkg's status file read, no program
run), and serviceman holds them against Canonical's CVE file of that release, the one OpenSCAP
reads (`security-metadata.canonical.com/oval/com.ubuntu.<codename>.cve.oval.xml.bz2`). The file
is asked for whole, so nothing about the machines leaves serviceman; asked again an hour later,
and taken only when Canonical changed it; unpacked by bunzip2 a line at a time, and its critical
CVEs kept in the state folder, `vulnerabilities/<codename>.json`. A list that could not be read
is kept as it was, and asked again ten minutes on.

| It says       | When                                                                                                 |
|---------------|------------------------------------------------------------------------------------------------------|
| fix out       | A fixed version is out and not installed: **Install updates**, and for a kernel, a restart after.     |
| restart       | The fixed kernel is installed, and an older one still runs: restart the machine.                     |
| Ubuntu Pro    | The only fix is in Ubuntu Pro's archive (a version with `+esm`), which apt here may not see.         |
| no fix yet    | Ubuntu has no fix out; where Ubuntu's page of it names the version the fix waits in, it says so.     |

For a CVE with no fix that hits a machine, serviceman reads Ubuntu's page of it
(`ubuntu.com/security/cves/<id>.json`) once a day, two at a time: a click on its row in the tab
shows the stopgap Ubuntu gives until the fix, where it gives one, and its name opens the page.

**You are told twice.** A critical CVE found on a machine that was not there before is a problem
on Health, the red bar on every page with it: **vps1: new critical CVE**, and
under it `CVE-2026-98432 in kernel`. Closing the bar marks the new ones of each machine in it seen, for
every page, and that problem goes; a CVE found later brings it back. A CVE whose fix is out is a
problem of its own until a look finds it mended: **vps1: critical CVE, fix available**, or, for a
kernel installed and not running yet, **vps1: restart for a kernel fix**; a new one whose fix is out already is said once, as the fix. A CVE with no fix, once seen, is no problem: the Security page keeps it,
orange. The first look at a machine finds every CVE that hits it new, and says them as one
problem. When each CVE was first found, and since when its fix is out, are kept in the state
folder's `vulnerabilities.json`, so a restart of serviceman calls nothing new.

Only Ubuntu's critical CVEs count: a 24.04 machine on kernel 6.8.0-147 was hit by 72 of them on
2026-11-07, every one in the kernel with no fix out yet, and by 1,651 high ones, nearly all the
same kind; a high one's fix, once out, counts among the security updates of the Updates check.
Not looked at: the packages inside containers' images, and any system but Ubuntu. Nothing
reaches you outside serviceman's page.

An agent from before 1.33.0 does not say what it runs; its column says so until it updates.
serviceman needs bunzip2 (the image has busybox's); without one the list is not read, and the
column says why. `GET /api/v1/remotes/<name>/vulnerabilities` is the tab as JSON, the
[Vulnerabilities module](../modules/vulnerabilities/README.md)'s API; `POST
/api/v1/vulnerabilities/seen` `{"remotes": ["vps1"]}` marks a machine's new CVEs seen.

## Its encrypted volumes

An encrypted volume is one file on one machine's disk, LUKS with ext4 inside, opened at a folder
of that machine: a stolen disk or snapshot shows random bytes and a size. The **Storage** page
lists every machine's volumes under its folders: the folder, open or closed, how full, and what
the file takes on the disk. **Close** and **Grow** are in a volume's row and on its own page; a
close that something still holds says what holds it, a process or a container, and closes
nothing; a systemd service's sandbox, which only sees the mount, holds nothing. **New volume**
makes one step by step: **Machine**, the one that keeps it; **Name**, and the folder it opens at;
**Size and passphrase**, one you type, kept nowhere; **Review**. Existing files of the folder are copied
in, and the unencrypted copy stays beside it for you to delete. **Open…** in its row opens it
again: you type it after
every reboot, and a lost one opens it never. A typed passphrase is hashed with argon2id at the
cost cryptsetup measures on the machine. Visual Agents makes and opens its own through the API,
with keys it holds. The work is the machine's root half's, and a key travels only over TLS, a
socket file, the same machine, a page loaded from this machine's `localhost` or the tailnet. The
module is `modules/volumes`, and its README has the API.

## When something is wrong

Every minute serviceman looks at everything it runs and knows, and the **Health** page, on
Home, shows what it found: one row per thing (a machine, a service, Logline and each
machine's lines, a forward), and one check per thing it does, green when it works, orange when
it works but wants a look, red when it does not, grey when there is nothing to say yet. What is
wrong comes first, one card each: where it is, since when, why, and what mends it. What does not
work now is before what works and wants mending, a fix that is out. A red bar under the page's
header says so on every page and opens it. Its **×** puts it away once the problems are seen, in
this browser; a problem not seen yet brings it back, and Health stays red on Home meanwhile. A
problem shows once it is seen twice in a row, so a blip of a second is not one, and leaves on its
own once it is mended. Each is written to the log too, `problem_begin` and `problem_end`
([The log](logs.md)).

| It looks for                                       | How                                                                                                                  |
|----------------------------------------------------|----------------------------------------------------------------------------------------------------------------------|
| A machine that was here and went offline           | Its link.                                                                                                            |
| A copy of a service that does not answer           | A request to it, the way a visitor's goes.                                                                           |
| A service serviceman stopped trying to start       | Its starts in a row that failed, as many as its policy allows: it stays off until somebody does something.           |
| A container Docker was meant to keep running, down | Docker cannot start it, it keeps failing, or on-failure gave up; one stopped by hand is not, whatever its exit code. |
| A running container whose mounted files are gone   | Each bind mount looked for on the machine: it runs on what it holds open, and will not start again after a restart. One the agent may not open (the shared folders' home, root's alone) is not gone, and is asked once a link, not every minute. |
| Lines Logline does not take                        | What Logline answered the machine last, how long nothing went while lines wait, and how full the machine's store is. |
| Logline's viewer not answering                     | A request to it, the way Open Logline goes: the viewer `ui` names; the one the control page serves is not asked.     |
| A critical CVE, new or with a fix out              | The machine's last Security look against Ubuntu's list: a new one until the bar is closed on it, a fix out until it is in use. [Its vulnerabilities](#its-vulnerabilities). |
| The apps' own ports without https                  | tailscale's answer to serviceman's last ask for the tailnet's certificate: its reason, what mends it, and a link to Tailscale's DNS page when HTTPS is off for the tailnet ([An app's own port](config.md#an-app-sent-to-serviceman)). Not shown while the Tailscale page has it said there alone. |

What a card says, and what to do about it:

| A card                                        | What it means, and what mends it                                                                          |
|-----------------------------------------------|-----------------------------------------------------------------------------------------------------------|
| **laptop offline**                            | Its agent is not connected. See that the machine is up and its agent runs, with the command the card has. |
| **shop: start failed**                        | It stays off until **Start** is pressed on its page, its settings change or its machine comes back.        |
| **shop: no response**                         | It runs and does not answer. Its log says why; a restart from its page often helps. One serviceman did not start is not restarted from here. |
| **web down on vps1**                          | `docker logs web` says why. Where a file it mounts is gone, put it back first: Docker leaves an empty folder in its place. Then `docker start web`. |
| **web: mounted files missing**                | It runs on what it holds open. Put the files back before Docker or the machine restarts: after that it cannot start. |
| **vps1: no logs sent**                        | Logline or the way to it is down. Lines wait on the machine and go once it answers.                        |
| **vps1: logs refused**                        | Logline takes no line of the machine. With a `401` its token is wrong: give it a new one on its **Logs** tab. Where Logline says it sees another address, most often after Tailscale was updated on Logline's machine, restart Docker there. |
| **vps1: log queue almost full**, **vps1: log collection stopped** | New lines stay with Docker until there is room, and what Docker rotates away meanwhile is lost. Let Logline take what waits. |
| **vps1: some logs refused**                   | The lines in `logline/spool/refused/`, in the agent's folder: Logline will never take them as they are. Nothing sends them again: [send them by hand](config.md#logline), or delete them. When the folder is full, the next line refused holds up every line behind it. |
| **Apps: no HTTPS**                            | In Tailscale's admin, on its DNS page, turn on MagicDNS, then HTTPS Certificates. serviceman looks again every 10 minutes, with no restart. |
| **vps1: new critical CVE**                    | No fix is out yet. The machine's **Vulnerabilities** tab has Ubuntu's stopgap, where there is one.         |
| **vps1: critical CVE, fix available**         | Install its updates. A fixed kernel then needs a restart.                                                  |

The word beside its name is the one Home and the bar say: how many problems, one a card. Four tiles
follow, **Machines**, **Services**, **Logs** and **Forwards**: the machines linked, the services that
answer, the machines whose lines reach Logline and the forwards that listen, each of how many, with
a link to those that are not. **Check** beside its header looks at once, without waiting for the minute
(`POST /api/v1/health/check`, the owner's alone). Health shows the rest beside the problems,
said but not counted as problems: a table card per part, Machines and Services side by side,
what is wrong first. Machines show their link, agent and room; Services their state and
answers, five and then the rest on a click. A click on a row opens its own page, with every check
and its detail. Logline's store counts as
working while the machines' lines are taken: its address is theirs to reach, and serviceman may
not be able to look it up.

| Check            | Orange or red when                                                                                     |
|------------------|--------------------------------------------------------------------------------------------------------|
| Agent            | It runs an older agent than serviceman serves, or will not update (it says why).                       |
| Disk             | Under 10% of the disk is free; red under 3%.                                                           |
| Memory, CPU      | Under 5% of the memory is free; the CPU is 90% busy or more.                                           |
| Updates          | Security updates wait, or the machine wants a restart after an upgrade.                                |
| Firewall         | ufw is installed and off. Asked every five minutes, one `ufw status`; grey where ufw is not there.     |
| Security         | The Security page's last look found something to mend or to look at; orange either way.                |
| Domains          | The machine did not take its door table.                                                               |
| Forwards         | A forward cannot listen, or one of its two machines is away.                                           |

## When the machine is away

| What you see                                               | What it means                                   |
|------------------------------------------------------------|-------------------------------------------------|
| `remote vps1: offline, the link held 4h 2m`                | The link dropped. The agent dials in again.     |
| `[remote_service_lost] service=kept remote=vps1`           | Its containers keep running over there.         |
| `502 shop: vps1 is offline`                                | A visitor asked for a service on a dead remote. |
| `remote vps1: an agent dialled in with the wrong token`    | Someone knocked with the wrong secret.          |
| `No response, 1m 12s`                                      | The link is up, and what it was asked waits.    |

**No response** is said of a machine whose calls wait while its link stays up. Every call, every
file and every keystroke rides that one link in turn, so a big file on its way waits ahead of
whatever is asked after it: its page names the file, how much of it was sent and written there,
and when its bytes last moved. A file keeps about a second of the pace the machine takes it at
on its way, 256 KB to 4 MB, so behind a file on a link that moves a call waits about a second,
a few seconds on a link under 256 KB/s, where a full 4 MB held one 40 s on a link of 100 KB/s.
A call that waits longer is a link that slowed all at once, or one that carries nothing at all.

A link that carries nothing to the machine, or barely anything, is not waited out. When a call
has waited 30 s, the machine is still heard, and a file to the machine has bytes it has not
written, still for 30 s or sent to it 30 s ago and still not there, serviceman resets the link
(`remote_dropped reason="the way to it stood"`, or `"the way to it fell behind"` when its bytes
still moved within the 30 s) and the agent dials a fresh one. The agent does the same by itself when it
has heard nothing at all for 30 s while a file comes in (`agent_host_stood`), in case the reset
is stuck too. The file in flight is cut: an upload in
parts goes on from its last part, and a copy between machines from where the disk says it
stands.

A service on that machine reads **lost** while the link is down, not stopped: nobody stopped
it, and this host simply cannot see it. The address it last answered on is kept, and the page
says why.

The agent dials again after 1s, then 2s, doubling to 30s, for as long as it takes. When it
comes back, a container still running over there is adopted, not started twice, a container
that has gone becomes stopped, and a service with `"start": "always"` is started then.

## Testing its link

**Test**, on the Agent card of a machine's Configure tab, measures the link the way a file
uses it, in about twenty seconds: zeros sent to the machine as fast as it takes them for eight
seconds, then from it for eight, a quick call asked every quarter second all the while, and the
counters of both ends' networks read before and after.

Each way is a chart: its speed over time, red where its bytes stood a second or more, and in
amber how long a call waited at that moment, on one scale for both ways. Beside it the speed,
the longest a call waited and the longest the bytes stood; under them the round trip with the
link idle, the UDP datagrams each end's buffers dropped (`RcvbufErrors`, `SndbufErrors`) and
the TCP segments each sent again (`RetransSegs`), here and on the machine. A machine that is
not Linux says no counters, shown as `—`.

A call waits behind about a second of the bytes on their way, so a full link shows calls of a
second or so and no red. Red, with calls waiting as long, is the way standing. The link is
busy while it runs, and one test at a time runs for a machine. It needs agent 1.31 or newer;
an older one is told so. The log says `link_test_begin`, then `link_test_end_ok` with the
numbers, or `link_test_end_error` and why.

```
POST /api/v1/remotes/<name>/link-test
```

answers, when the test is over, `{summary, idle_ms, down, up, here, there}`: the numbers in
`summary`; each way's `samples` (`[ms, bytes]`), `pings` (`[ms asked, ms waited]`) and
`stood_ms`; each end's counters `before` and `after`.

## Dialling in over a socket file

An agent does not need a port at all:

```
node ~/serviceman-agent/agent.js --url unix:///run/serviceman-control.sock --token 0c0f…a91b
```

That is the same door the control page answers on (`control.socket`). Forward it and the machine
can be anywhere:

    ssh -R /run/serviceman-control.sock:/run/serviceman-control.sock vps1

Now the agent on that box dials a file, serviceman listens on nothing, and no port is open at
either end.

## Reaching this host

The service port is bound to `127.0.0.1` until the config widens it, so an agent on another
machine has nothing to dial yet. Give it an address:

```json
"listen": {"host": "0.0.0.0", "port": 8080}
```

The control page does not open with it — it still answers only the machine serviceman runs
on. The remote door is the one thing on that port a stranger may knock at, and the token is
what gets them in.

## A machine that takes the traffic

Beside the agent is `http.sock`, and whatever connects to it is answered by the agent itself.
A machine that owns a public address needs nothing on it but the agent: no serviceman, no port
open to one, and no tunnel of your own.

**The agent routes; serviceman only writes the table.** For each name its door answers, the
agent asks the wall in front of it, and only when the wall was reached and said yes carries the
request to the service — straight to it on this machine, or to the agent of the machine it runs
on, over the tailnet. serviceman writes each machine the table it routes by — its names, where
each service they need runs, how to reach the other machines' agents — and the machine keeps it
on its own disk (`doors/table.json`, beside the agent). serviceman is in none of the traffic:
with it down, the doors go on answering from the table they hold, and a machine that restarts
meanwhile serves what it served before.

What the table cannot route still goes to serviceman over the link, as every request did before
the doors routed themselves: a name the table does not have, a service serviceman answers
itself. There it is held to the door's rules the same way, a websocket handshake as a request:
the name's service, behind its wall, and never the control page. Those stop when serviceman
does.

**A service on this machine** is found the way it is now: a container by asking docker for the
port it has — and starting it first, if it is stopped, which is how a sleeping service wakes
with serviceman away — a program by its port, an address serviceman does not start by that
address. A program that sleeps is started again the way it was last started: the agent keeps its
command line, folder and environment beside its other notes, readable by the agent's user alone,
as the service's secrets are, and starts it from them. Requests through the door count as the
service being in use: serviceman does not stop as idle what a door is keeping busy.

**The door wakes a service only as it is now.** The table says what its container has to be, and a
mark of its secrets and of its install line. Where the machine has another, the service was changed
while it slept: its image, its command, a variable, a secret saved or taken away. The door hands
that visit to serviceman, which starts the service as it is now, as it does one that never ran
there. A service still on its way up is serviceman's too, so a visitor sees its waiting page rather
than an error. With serviceman away, a visit to a service that was changed is an error until it is
back: the door never wakes the one from before.

**A service on another machine** is asked of that machine's agent: each agent listens for its
peers on its tailnet addresses, port `7303` (`--peer-port`, `SERVICEMAN_PEER_PORT`; `0` turns it
off), and answers only a caller holding the token serviceman gave it, and only for the services
that run on it. What it cannot wake by itself it hands to serviceman over its own link, and
serviceman answers by the rule of the door the visitor asked, its wall asked again. The **Domains**
page says, for each machine, whether it routes by itself and holds the latest table, under
**Machines** at its foot.

**A board's port is a door of its own,** on `127.0.0.1` alone, at each board published on the
machine ([App boards](config.md#app-boards)): it routes by the same table, the board's names in
it, and is open whenever a board is there, door asked for or not.

**There is no door until one is asked for.** `--http-socket-mode 0660` (or
`SERVICEMAN_HTTP_SOCKET_MODE` in the agent's `env`) is the whole of the asking: without it the
agent opens nothing, and a machine carries requests in only because somebody said it should.

The mode is also the whole of who may knock — `0660` and a group for that machine's web server,
`0600` for nobody but the user the agent runs as. The door stands for the life of the agent,
link or no link.

```nginx
upstream serviceman {
    server unix:/home/you/serviceman-agent/http.sock;
}

server {
    listen 443 ssl;
    server_name devservice.example.com;

    location / {
        proxy_pass http://serviceman;
        proxy_http_version 1.1;
        # the door routes by this name and nothing else
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection $connection_upgrade;
        proxy_read_timeout 1h;
        # an event stream goes out as it comes, an upload as large as the service takes
        proxy_buffering off;
        client_max_body_size 0;
    }
}
```

**A door answers the names it was given, and none at all by default.** A rule is a name and
the service that takes it, written on the machine's own entry. A service's **Settings** list its
**Public addresses**: **New address** asks for one, a page of its own, and a row's ⋯ disables one,
enables it again or removes it. The **Domains** page has every machine's, a table card of names
with the machine, the service, the wall in front and how each stands (**active**, **machine
offline**, **not set up** where the machine has no door yet, **no access** where its web server
cannot reach the door, or **disabled**), what needs you first; **New domain** asks for one there, and
a name's row opens its own page, where it is changed. The name's DNS has to lead to that machine:

```json
{"name": "laptop", "token": "0c0f…a91b", "inbound": {"echo.example.com": "echo", "*.example.com": "site"}}
```

The name is not the service's own address: `echo` goes on publishing whatever it publishes,
and this is a name it also answers to, on that machine's front. Nothing has to be renamed to
be served from another machine.

**One rule for every app under a domain:** `"*"` in place of a service's name answers each name
under the pattern with the service whose own address it is, whichever that is when a visitor
asks, so an app sent to serviceman ([An app sent to serviceman](config.md#an-app-sent-to-serviceman))
is reached from outside the moment it is made, with no rule of its own:

```json
{"name": "vps1", "token": "0c0f…a91b", "inbound": {"*.apps.example.com": {"service": "*", "auth": "authwall"}}}
```

A name no service has is a 404, and the wall is not asked for it. serviceman answers such a name
itself, over the machine's link, and asks the wall once: the door hands it over as it is.

A rule can be disabled without being taken away — the name keeps its place and stops
answering, which is what an afternoon of quiet wants rather than retyping it later:

```json
"inbound": {"echo.example.com": {"service": "echo", "off": true}}
```

### A wall in front of a name

`auth` names a service to ask before anything behind it is touched —
[authwall](https://github.com/vbarbarosh/authwall), or anything that answers the same door:

```json
"inbound": {
    "sam.example.com": {"service": "notes", "auth": "authwall"},
    "*.example.com":   {"service": "site",  "auth": "authwall"}
}
```

Nothing is proxied through the wall. The door asks it `GET /auth/sidecar` with the name that
was asked for, the whole address, the visitor's cookie and their address, and reads the answer:

| The wall says     | The door does                                                             |
|-------------------|---------------------------------------------------------------------------|
| `200`             | Answers with the service, carrying the wall's `X-Auth-User` to it.        |
| `401` or `403`    | Sends the visitor to `/auth/sign-in?return=…` on the name they asked for. |
| nothing, or else  | Answers 502 and touches nothing behind it: a wall that cannot be asked is a closed door. |

`/auth/…` on a walled name is the wall's own: its sign-in page, its callbacks. That is what
lets the sign-in happen on the visitor's own address rather than somewhere else.

A service can stand behind a wall of its own, at every address it has and on every door
([behind a wall at every address](config.md#behind-a-wall-at-every-address)): its wall is the
one asked, in place of the rule's.

**Their address is the one the front saw.** The wall is told the last address in
`X-Forwarded-For`: a front adds the address it saw to the end of whatever the visitor sent, as
`$proxy_add_x_forwarded_for` does above, so the ones before the last are the visitor's to write
and are never told. With no address there it is `X-Real-IP`, and with none there either the wall
is told none. A front that sets neither header vouches for nothing, and then both are the
visitor's: keep those two lines of the block.

**One wall stands in front of as many names as point at it.** It never learns where any of them
lead, so nothing about it changes when a rule does. The wall may run on any machine: the door
reaches it the way it reaches any service. serviceman writes nothing into its environment: the wall's own name (`AUTHWALL_PUBLIC_URL`), the cookie domain shared by the names
it guards (`AUTHWALL_COOKIE_DOMAIN`), and who may sign in (`AUTHWALL_ALLOWED_EMAILS`) are
yours, and are the whole of what it needs.

The service behind a wall is untouched — it keeps its own address, and answers there as it
always did. Whatever a visitor claims about themselves in `X-Auth-User` is dropped: what the
service reads is the wall's word.

### A port at home, on a public name

A port of a computer with no public address (the laptop, behind the home router) is served on
a name of the machine that has one. It is an `external` service on the laptop and a rule on the
machine, nothing more:

```json
"remotes": [
    {"name": "vps1", "token": "0c0f…a91b", "inbound": {"phone.example.com": "phone-door"}},
    {"name": "laptop", "token": "5e1d…07c2"}
],
"services": [
    {"name": "phone-door", "type": "external", "remote": "laptop", "publish": {"host": "phone-door.localhost"}, "upstream": "127.0.0.1:8771"}
]
```

The request comes in at vps1's front, its door hands it to the laptop's agent over the tailnet,
and that agent carries it to `127.0.0.1:8771`. Nothing at home opens to the internet, and the
port may stay bound to the loopback. The body is streamed both ways, so an upload and an
event stream that stays open for hours pass as they are; whatever the front sets (an upload
limit, a read timeout, buffering) still holds, and so does a CDN's (Cloudflare drops a stream
quiet for 100 seconds). Both are in the config, so they outlive a restart of either side.

**What a door carries is marked.** Every request it carries gets `X-Serviceman-Relay: 1`, set
over whatever the visitor sent, so a service that lets more in at home (a pairing, a first
sign-in) can refuse it to whoever came through a door. Who they are is the last address in
`X-Forwarded-For`, the one the front added: the ones before it are whatever the visitor sent.

**When the laptop is away** (asleep, off, off the tailnet), the door waits 10 seconds for a
connection and answers `502`. A front or a CDN may answer for it with a 5xx of its own, so a
client reads any 502, 503, 504 or 52x as "not reachable now".

## A port or a socket from one machine to another

A forward makes a port of one machine show up on another, the way `ssh -L` does, with no ssh:
the machines' agents carry it. `from` is where the service is, `to` where it shows up. The
**Forwards** page's **New forward** asks for them step by step, or on one page: **From**, the
machine and its port, address or socket; **To**, where it comes out, the two drawn as cards
joined by an arrow; **Review**, with a label, unique among the forwards and made of the service's end
when it is left empty. A Loki on vps1's loopback, as a socket file on the laptop:

```json
"forwards": [
    {"label": "Loki on vps1", "from": {"remote": "vps1", "port": 3100}, "to": {"remote": "laptop", "socket": "~/repos/loki.sock"}}
]
```

The laptop's agent listens on `~/repos/loki.sock`. Each connection goes straight to vps1's
agent, over the tailnet, on the port its door's peers use (`7303`), asked with the token
serviceman gave vps1; vps1's agent opens `127.0.0.1:3100` and joins the two. serviceman tells
the laptop where vps1's agent listens, and vps1 which forwards it may be asked for, and carries
none of the bytes. A port works as well as a socket at either end, and a service at home
brought to a server is the same thing written the other way round.

- **The socket stays.** The agent keeps listening while its link is down: a connection then is
  closed at once, and the first one after the redial goes through. A dead ssh holds a socket
  for as long as its keep-alives take to notice; a forward has none to wait for.
- **Through serviceman when it has to.** When vps1's agent does not answer within 3 seconds
  (the laptop off the tailnet, vps1's peer port off), the connection opens a stream over the
  laptop's link to serviceman instead, serviceman opens one over vps1's link and joins the two,
  as before peers; vps1 is asked again 30 seconds later. An agent from before the straight way
  at either end goes that way every time; update it.
- **Nobody else's.** A socket file is `0600`, for the agent's user alone; a port is bound to
  `127.0.0.1`. vps1's agent opens only the forwards serviceman wrote into its table, for a
  caller with its token, and nothing else of the machine; through serviceman, a machine may
  open only the forwards whose `to` is itself: one that names another machine's forward is
  refused, and nothing is dialled for it.
- **A socket someone else answers on is theirs.** An `ssh -L` already on that path keeps it; the
  page says the forward cannot listen, and it is tried again every minute. A file left by a
  process that is gone is taken over.
- **What it says.** The **Forwards** page lists every forward: where it listens, whether a connection
  would go through now and if not why (`vps2 is offline`, `Agent on laptop is outdated`), whether it goes straight or through serviceman and why, the
  connections open and in all, the bytes each way, and the last failure. What goes straight is
  counted from what the laptop's agent tells, every second.

Both ends run the agent, so a host that runs none (a box you only ssh into) still needs ssh.
A forward carries bytes and nothing else: what is spoken over it is between the two programs.

A program serviceman runs on a machine brings its port to another in its own form: **Its port on
another machine** writes the forward beside the program, which then goes with it, renamed and
removed with it ([Its port on another machine](config.md#its-port-on-another-machine)).

### Copies between machines

**Copy…** in Files copies a file or a folder from one machine to another. serviceman runs the
copy, and the bytes go straight between the two agents, as a forward's do: serviceman has the
agent of the machine copied from open that file or folder, under a secret made for this copy,
and asks the agent of the other to fetch it there, part by part, over the tailnet on port
`7303`. It hears how far each part is, and carries none of it.

- **The folder there is [picked from a list](#a-folder-of-a-machine-picked-from-a-list),** the ones
  copied into lately first. One that is not there is said before the copy makes it.
- **What is there already is asked about first:** which files they are, the size and the date of
  each on both machines, and which are newer there. The rest is copied, or they are written over
  too, or nothing goes.
- **What is open is that file or folder,** to that secret, while the copy goes: a path outside
  it, through a link or `..` too, is refused, and each refusal is a line in the machine's log.
  It is shut when the copy is over, cancelled, paused or failed, and when that machine's link to
  serviceman ends.
- **Through serviceman when it has to.** Two machines that do not reach each other, one of them
  off the tailnet or its peer port off, and an agent from before straight copies: the bytes go
  over the two links, as they did before, from where the copy stands. The copy says which way it
  goes, and why when it is not straight.
- **Within one machine** its agent reads and writes its own disk, and the bytes go nowhere.
- **For a machine whose firewall asks:** the one copied from takes connections on `7303` from
  the tailnet; the one copied to only dials.

How a copy goes on after a drop, and what is left out of a folder:
[Copies between disks](../modules/file_manager/README.md#copies-between-disks).

### A folder of a machine, picked from a list

Wherever the page asks for a folder of one machine, the folders there stand under the field: in
**Copy…** and **Move…** of Files, at both ends of a mount, for a shared folder, a folder of
logs, a file browser's folder, a folder in an app's **Data** tab, and a program's **Working
directory**.

- **A press on a folder goes into it,** and what is in it is the next to pick from. **Up to** goes
  up, and in a form **Use** takes the folder as it is written so far, one that is not there yet
  too. A name begun is finished with Enter or Tab, and a whole path may be written or pasted.
- **What is at the place is said before the form is sent:** a file, where a folder is meant; a
  folder that is not there, and what comes of it; one the machine's agent may not read; and, where
  something is to be mounted, one that has files of its own.
- **For logs the list says which files are read,** all the folder's or those a pattern of their
  names fits, `/var/log/nginx/*.log`; `/var/log/syslog*` reads that one file.
- The folders are read as Files reads them, by the machine's agent and as the user it runs as. A
  machine that is away shows none, and the path is written by hand.
- A folder of no one machine is written by hand as well: one of serviceman's own, a program's that
  runs on whichever machine has a tag, and a token's, which may be for several machines.

### Both ends on one machine

`from` and `to` may be the same machine: an address it reaches, brought to its own loopback.
Its agent then joins the two itself, and each connection goes straight to the address, over the
network the machine is on, the tailnet; serviceman tells the agent where and carries none of it,
and the forward goes on while serviceman is away. The **Forwards** page counts it from what the agent
tells it, once a second.

It is made for an app of serviceman's opened on the laptop by `localhost`. A browser lets a page
use the microphone, the camera, screen recording and the clipboard only in a secure context:
over https, or on this computer. `http://notes.localhost:5460` is this computer, with no
certificate:

```json
"forwards": [
    {"label": "notes on the laptop", "from": {"remote": "laptop", "host": "serviceman.tail1234.ts.net", "port": 3400}, "to": {"remote": "laptop", "port": 5460}}
]
```

- **serviceman's port for the app, not the app's machine.** `:3400` is the app's own port on
  serviceman ([An app sent to serviceman](config.md#an-app-sent-to-serviceman)), so the app
  starts on its first visit, stops when nobody comes and stands behind its wall. Straight to the
  machine the app runs on, serviceman would see none of the visits.
- **A name under `.localhost` for each app.** Chrome and Firefox send any name under
  `.localhost` to this computer. `notes.localhost:5460` and `board.localhost:5461` keep their
  cookies apart; `localhost:5460` and `localhost:5461` share them, since a cookie does not tell
  ports apart.
- **Never where it listens.** A far end that is the forward's own socket file, or its own port on
  the loopback, would reach itself with each connection: the config refuses it.
- **An agent older than 1.39** is not told the far end, and its connections ride the links
  through serviceman as before, three trips for one; update it.

### A forward onto serviceman itself

`to` may be serviceman itself instead of a machine: `"here": true` in place of `remote`.
serviceman then listens in place of an agent, and the machine with the service is the only one
that needs one. vps1's Loki, as a socket file beside serviceman:

```json
"forwards": [
    {"label": "Loki on vps1", "from": {"remote": "vps1", "port": 3100}, "to": {"here": true, "socket": "sockets/loki.sock"}}
]
```

- **Where the socket lands.** In serviceman's state dir (`SERVICEMAN_STATE_DIR`), written from
  it: `sockets/loki.sock` is `data/sockets/loki.sock`. A path from `/` or `~/`, or one that goes
  up with `..`, is refused. Its folder is made when it is missing. `bin/run` already mounts the
  host's `./data` at `/app/data`, the state dir in the image, so the socket is on the host's
  disk at `./data/sockets/loki.sock` with no extra docker mount.
- **Whose it is.** The socket is `0600`. A serviceman that runs as root, as it does in a rootful
  docker, gives it, and any folder it made for it, to whoever owns the state dir: on the host,
  the person who owns `./data` opens it, and nobody else. Any other serviceman keeps it for its
  own user.
- **A port** (`"port": 3100`) listens on serviceman's own `127.0.0.1`. Under `bin/run` that is
  the container's loopback, which the host does not reach; a socket is the way out of it.
- **The rest is a forward like any other.** A connection while vps1 is away is closed at once
  and the reason is kept; a file left by a serviceman that crashed is taken over, a file that is
  not a socket is never deleted, and a socket that cannot listen is tried again every minute and
  shown on the page. A forward disabled or taken out of the config closes, and its file goes.

## Through a reverse proxy

The agent asks for an HTTP upgrade on `/api/v1/remote`, the same shape as a websocket. nginx
and caddy carry it with their usual websocket block; give it a long read timeout, because the
link is quiet between requests.

```nginx
location /api/v1/ {
    proxy_pass http://127.0.0.1:8080;
    proxy_http_version 1.1;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection $connection_upgrade;
    proxy_set_header Host $host;
    proxy_read_timeout 1h;
}
```

A CDN in front will not hold a link open for hours. Point the agent at the origin.

## What the token buys

Whoever has the token can dial in as that remote. Then this host will run containers on that
machine, read their logs, make folders for their volumes, and reach any port on its loopback
through the tunnel. Treat it like an ssh key: one token per machine, 32 random bytes, kept in
a file only root can read.

What the token does not buy is this host's memory. Every stream on the link has a window, 256
KB, or 4 MB for a file's bytes, and this host counts it for itself: a stream that is sent more
than its window and one piece unread, or is given room for bytes it was never sent, is dropped
with `EWINDOW` at both ends, and room made for bytes still in this host's own queue counts once
the link has taken them. A machine has at most 1024 streams of its own open towards this host,
one for each request its door hands on and one for each connection to a forward: the next one
is refused (`ETOOMANY`), which a visitor at that door meets as `502 Bad Gateway` and a
connection to a forward as a close, and none is taken before the machine's hello (`ENOHELLO`).
The link carries on in each case, and the log says each once a link (`remote_link_error`).

The other direction is wide. The agent does what this host asks, and this host asks for a great
deal: it runs containers and any command line (a `shell` service), opens shells on the machine
and keeps them, reads, writes and deletes files as the user it runs as, lists that machine's
processes, ports, packages and disks, and takes a picture of its screen where it has one. It
upgrades packages with apt; and where the machine has the agent's root half
(`sudo bin/install-root`), it writes ufw's rules, turns ssh's passwords off, turns automatic
updates on, opens `/dev/kvm` and the video card to its apps, and makes, opens and mounts encrypted
volumes and shared folders, as root. Streams
go to any port on the machine's loopback and to its docker socket. So a remote trusts this host
as much as this host trusts whoever reaches its control page: whoever holds the owner's token
there holds every machine as its agent's user, and as root where the root half is. A token
made for an agent on the Tokens page is narrower: its machines, its rights, its folders.

Nor does the agent dial the `--url` alone. It sends the machine's log lines to Logline where
that is set up, dials the other machines' peer port (7303) for a name one of them serves or a
copy from one of them, and fetches juicefs from its release on GitHub the first time a shared
folder is mounted. A forward's listener is the one way a connection on the machine reaches the
host, and only under a forward's label.

## Not built yet

- A compose stack cannot be run by an agent.
- Nothing is placed automatically: you name the remote, or the service does not run.
