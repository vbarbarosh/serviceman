# What serviceman is

serviceman sets up the machines you give it, and their agents serve. Each machine, the box
beside serviceman or a VPS across the world, runs an agent that dials serviceman and is told
what to run there and which names its door answers. The agent answers those names itself: it
starts the service behind a name at its first request, asks the wall in front of it, and has it
stopped again when nobody visits. A box that would run twenty idle containers runs the two
people actually use.

serviceman runs no docker and no program of its own: it holds the config, the control page and
the tables it writes for the machines' doors. The machines' agents reach each other directly,
so no request waits on one place, and there can be as many machines as you like. A few things
still come through serviceman's own door ([What a request meets](#what-a-request-meets)).

Nothing else changes for the visitor. The address works, the page opens. Whether the
service was already up, or was started three seconds ago for this very request, is
the agent's business.

## What it serves

| Kind       | What it is                            | How it is run                                                  |
|------------|---------------------------------------|----------------------------------------------------------------|
| `docker`   | A docker image                        | The agent runs `docker run` on a port docker picks, then `stop` |
| `shell`    | A program on a machine of yours       | The agent runs it and keeps it alive, stopped with its group   |
| `external` | Something already running             | Never started or stopped — an address, and a proxy             |
| `files`    | A folder of files: a page, an app     | Served by serviceman itself; nothing runs                      |

A `docker` and a `shell` service name the machine they run on — one, a list, or a `#tag` —
and that machine runs the agent. See [Remotes](remotes.md).

The control door also serves `/navplace`: every service that has an address, as a NavPlace
collection, for the desktop app or a page of your own to draw.

Containers are stopped, not removed, unless you remove one on the Docker tab. A definition
that changes replaces its container at the next start. Containers that already run when serviceman boots are adopted, not started
twice.

## What a request meets

serviceman sets up; the machines serve. A name that comes in at a machine's door is answered by
that machine's agent, by the table serviceman wrote for it and the agent keeps on its disk:
serviceman is in no step of it, and the door goes on with serviceman away. The agent asks the
wall in front of the service, wakes it when it is asleep, waits for it to answer (up to a
minute), and carries the request straight to it, or straight to the agent of the machine it
runs on; it tells serviceman afterwards that the service ran.

serviceman's own door answers what still comes through it: a name at serviceman's own address,
a folder of files, an app on a socket file, a name a machine's table does not have, and a door
rule of `*`, whose app serviceman looks up. There:

1. serviceman reads the `Host` header and the path, and finds the service. The exact
   hostname wins over `*.example.com`; the longest path prefix wins over a shorter one.
2. A running service gets the request at once.
3. A sleeping service is started. Requests that arrive together start it once.
4. serviceman waits until the port answers — a started container is not a served page.
5. Under 2.5 seconds nobody notices. Above it a browser gets a waiting page that reloads
   itself the moment the service answers; everything else keeps waiting.

Websockets wake a sleeping service the same way and hold their instance for the life of
the socket.

## Addresses

An address is a hostname with an optional path:

    grafana.example.com          one service on its own name
    *.example.com                every name under it
    tools.example.com/pdf        one service on a path of a shared hostname
    tools.example.com/img        another service on the same hostname

With `publish.strip_prefix`, the service behind `/pdf` sees `/report` instead of `/pdf/report` —
apps that expect to live at the root need it.

The **Addresses** page lists every name a request arrives on, each app's own port among them, with
its whole way: who opens it, whether it does, and where it is set.

| Who opens it  | How it is found                                         | ✓ when                                        |
|---------------|---------------------------------------------------------|-----------------------------------------------|
| this computer | a `.localhost` name, by itself                          | always                                        |
| your tailnet  | an app's port on serviceman's tailnet name              | the port listens and tailscale names serviceman |
| your tailnet  | a name under the apps domain, by serviceman's DNS       | this computer's DNS leads it to serviceman    |
| anyone        | its own DNS, to serviceman or to a machine's door       | its DNS leads to that machine's address       |

A name is looked up as this computer's DNS answers it, every 30 seconds while the page is open.
✗ is what was measured not to work (no DNS answer, another program on the port, `apps.dns` not
set), said under it; ? is a DNS answer that leads elsewhere, said with both addresses: a cloud
machine's public address is often on none of its own interfaces, so serviceman does not call it
broken. **Set in** opens where the name is written: the service's page, the settings of
every app on **Services**, the config at its `apps` domain, or **Doors**.

## Policy

Every service carries the rules of its own life: when to start, when to sleep, how long a
start may take, how long a request may wait.

| Field              | What it does                                               |
|--------------------|------------------------------------------------------------|
| `start`            | At the first request, or with serviceman and stay up       |
| `stop_after_idle`  | Sleep after this much quiet; `false` stays up              |
| `start_timeout`    | How long a start may take before it counts as failed       |
| `request_timeout`  | A request with no answer for this long gets 504            |
| `instances`        | How many copies of the service may run                     |
| `concurrency`      | Requests one instance takes at once; the rest wait in line |
| `warmup`           | When a line is long enough to start another instance       |
| `scale_down_after` | An extra instance with no work for this long is stopped    |

A service with more than one instance is a pool. Requests go to the least busy instance.
A queue that grows warms up the next one, and quiet extras shrink back to the floor while
the service itself stays up.

## The control page

`serviceman.localhost` (and a second port of its own) serves a small Vue page. It shows every
service, its state, its addresses, its policy and its instances, and it does the work:

- **New service** — one question a screen, or all of them on one page: what it is, where it
  comes from, the machine, its address and who may open it, then Check. The name and the port
  come from the image when left empty, and an address with a path strips its prefix. The rest
  — storage, policy, copies — stays on serviceman's defaults until changed on Check.
- **The service page** — its name, its state, its buttons and its tabs in the head on top, then
  all it is on one screen: in one card what runs, where, in which folder, at which addresses and
  when, in the other its variables, its folders and its databases. The pencil of a row opens its
  form there; **Save** writes it at once, **Cancel** puts it back.
- **Start**, **Stop** — by hand, whatever the policy says.
- **Logs** — what the service writes, from Logline; the visits to it, for a folder of files or
  an app already running.
- **Files**, **Shell** — where the service lives. A program's are its folder on the
  machine that runs it: that machine's file manager opened there, and a terminal opened there,
  named after the service and kept running on the machine as its other terminals are. A docker
  service's are inside its running container, `docker exec` in a pane, one container at a time.
  `control.shell: false` takes the shells away.
- **Home** — the first page, at `/`: everything there is, by name. On the left every page in one
  list, with its count or the word of how it stands (`2 not working`, `2 to look at`), red or orange
  when it wants a look, and the page you came from marked. On the right every service and every
  machine, a cell each: a service is its letter in a colour of its own with the light of its
  state, its name and its address; a machine is drawn as what it is, a server, a laptop or a home
  computer, as its Settings' **Drawn as** says, with one light: green when all is well, amber
  while it does not answer, red when something is wrong with it, dark while it is away. A blue
  dashed ring turns around the light while work goes on there: a service starting, stopping or
  pulling, apt installing, a Docker long action, a mend. Three thin levels stand at the end of its
  cell: how much of its CPU, memory and disk is taken, orange from 80% and red from 92%, as on
  **Remotes**. A high one is said in words beside them (`Memory 81%`), and the pointer
  on the levels says all three numbers. A name opens its page here, an address opens the app in a
  tab of its own. What does not work is red, with the reason in place of its address, and comes
  first in its card as Home opens; what breaks while it is open turns red where it stands, and
  nothing moves. Past 40 services or 24 machines the card's foot says how many more there are and
  opens the whole list. The name in the header brings Home back from anywhere. On a phone the
  pages come first, two to a row.
- **Services** — every service, one row each: its name over its title, or over what is wrong in
  red, its kind, its machine, its address and its state. A filter and the state chips narrow it.
  It is at `/services`.
- **Every list** — a table in a card: the find box and the chips on top, a row for each thing
  with a red or orange edge when it needs you, **⋯** at its end, a menu of what can be done to
  it, the counts at its foot, fifty rows and **Show 50 more**. A click on a row goes a level in,
  to the thing's own page at an address of its own, `/tokens/<id>` say; **New …** opens a form
  the same way. The crumbs and the browser's Back lead out again, to the list as it was left:
  its words typed, its chips, where it was scrolled. On a phone each row is a card. **Addresses** lists every name that reaches a service, with who opens it and
  whether it does.
- **The head** — on top of every page, a list's, a thing's or a form's, and the same on each. The
  crumbs in a thin row; under them a picture (an app's letter in its colour, a machine as **Home**
  draws it, the sign of its page for the rest) and the name; beside the name how it stands and its
  buttons, however wide the window is; under the name one line of what it is. A list says how many
  it has, and after its buttons is the book that opens its topic in **Documentation**. A machine has
  its numbers after them, and a thing of several parts its tabs in a row under it. The head stays as
  the page scrolls under it.
- **Documentation** — what each section is, how it works and how to use it: a topic for each,
  with a picture, the text of [Sections](sections.md); then every longer doc of this folder, to
  read on the page. The list stands on the left, the open one marked, and a topic's button opens
  its section. It is at `/docs`, a topic at `/docs/tokens` say, a longer doc at
  `/docs/reference/config`, and a part of either at its own `#…`.
- **The crumbs** — on top of every page, where you are: `Home › Remotes › vps1 › Docker › web`. The
  first two are buttons, with no menu: the category opens its list, and **Home** the first page.
  Every other crumb goes back up to it; the address follows them, so a reload or a link lands on the
  same place.
- **Map** — all of it as one picture, in a card that counts its addresses, services and
  machines: every address to the service that answers it, every service to the machine it runs
  on (a solid line where it runs now, a dashed one where it may), and every machine to Logline
  where it sends its logs. Pointing at anything lights up what it is joined to; clicking opens
  it. On a phone the columns stand one under the other, without the lines. It is at `/map`.
- **Ctrl K** — finds anything by the words it carries, in any order: a service, a board, a
  remote, a database, an address, a folder. An address pasted whole finds what answers it. It
  finds pages too: `firewall laptop` is the Firewall of `laptop`, `new token` the form of one.
  A machine or a service opens on its **Overview**; found from the page of another, it opens on
  the tab that was open there, so the two can be compared.
- **The pencil** — the config file in a code editor, for the edge cases the form leaves
  out.

Every change is written to the config file and applied at once. A service that did not
change keeps running untouched. Nothing waits for a restart except `listen` and `control`.

## The log

Every line has the same shape — `[time][group_uid][sender] details` — and it lands in
`data/logs/<yyyymmdd>.log`, on the control page and on stdout, all three:

    [2026-08-21T16:57:07.113Z][cqhldlq3xclh][request_begin] GET /hello {"from":"","host":"whoami.test","ip":"203.0.113.9"}
    [2026-08-21T16:57:07.115Z][c8pox602ru6x][group_spawn] parent=cqhldlq3xclh
    [2026-08-21T16:57:08.201Z][c8pox602ru6x][docker_run] service=whoami image=demo/whoami
    [2026-08-21T16:57:08.269Z][cqhldlq3xclh][request_end] 200 0.156s whoami#1

Work that causes other work keeps the trace of what caused it, so one grep answers *why did
this container start* — and one grep of a sender answers *how often does this happen*. See
[The log](logs.md). `SERVICEMAN_LOG_DIR` moves the folder; `SERVICEMAN_LOG_DIR=none` turns
the file off.

## What it is not

- Not a load balancer for one big app. It is a door for many small ones.
- Not a TLS terminator. Put caddy or nginx in front and keep the `Host` header.
- Not a container builder. Images are pulled and run, never built.
- Not a scheduler. A service runs where you put it: the remote you name by hand, or the
  first online machine of the list you wrote. Nothing is placed for you, and nothing moves
  on its own.
- Not a runner. serviceman itself starts no container and no program: the agent on the
  machine does, and serviceman asks it over the link.

## The shape of the code

Plain CommonJS, one exported function per file, no framework. `node src/main` reads the
config, opens the doors and starts the reaper. The control page is Vue 3 and the Ace
editor, both vendored into `src/main/public/vendor/` — no build step, edit and refresh.

    src/agent/        the agent that runs on every machine that carries services, bundled into one file — `node src/agent`
    src/helpers/      generic common helpers, one function each
    src/main/         serviceman itself: both doors, :3000 and :3001 — `node src/main`
    src/main/public/  the control page, no build
    src/main/skins/   the looks of the pages, one folder per skin
    tests/            node --test, a docker stand-in in tests/bin/docker

The tests run without docker: `tests/bin/docker` answers like the real command and spawns
small HTTP servers, and every test that starts a service spawns a real agent against it, so
the whole life of a service — cold start, proxy, idle stop, restart, adoption, pool
scaling — is tested end to end, over the link.
