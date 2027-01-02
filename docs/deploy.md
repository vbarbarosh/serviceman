# Deploy

## Files

The control page is plain files in `public/` — Vue 3, xterm, the Ace editor and CodeMirror
are vendored, nothing is built at run time. After `npm install`, run `bin/vendor` once to
copy them out of `node_modules` into `public/vendor/` (the copies also live in the repo);
CodeMirror comes as many small modules, so `bin/vendor` bundles it into one file with esbuild.

## Hostnames

Every service needs a name that resolves to the serviceman host. One wildcard record is
usually enough:

    *.example.com.    A    203.0.113.10

`*.localhost` resolves to 127.0.0.1 on most systems, which is why the config in the repo
uses it.

## Port 80

Ports below 1024 need a privilege. Pick one:

    setcap 'cap_net_bind_service=+ep' $(which node)     # let node bind 80 directly
    # or keep 8080 and put nginx, caddy or a tunnel in front

## TLS

serviceman speaks plain HTTP. For HTTPS, put a TLS terminator in front of it (caddy, nginx,
cloudflare) and send everything to serviceman with the `Host` header untouched. serviceman adds
`x-forwarded-for`, `x-forwarded-proto` and `x-forwarded-host` for the service behind it.

## Docker

serviceman itself never calls docker. The agent on each remote does — including the serviceman
host, if it is to carry services — so it is the agent that needs an account in
the `docker` group, or `DOCKER_HOST` pointing at a socket it may use.

### serviceman in a container, with tailscale inside

`Dockerfile` builds serviceman together with a tailscale agent, for a host that should carry
neither. There is no docker command in the image: the containers of a service are started by
the agent on the remote that is meant to carry them.

    bin/build            # docker build -t serviceman .
    bin/run              # the repo as the source, on the host's own network, in front of you

`bin/run` is the one to work with: `--rm`, no daemon, the image as `bin/build` built it, with
this repo's `data/` mounted at `/app/data`, so its config and its logs stay between runs. The
image holds node, tailscale, the packages and the source: change any of those and it wants
`bin/build` again. `TS_AUTHKEY` is taken from your environment when it is set.
`demos/docker-compose.yml` is the same image left running on a host instead.

**Which version runs** is said after serviceman's name at the top of the page, as `v1.0.0`:
the version in `package.json`, which `bin/release` raises
([A newer serviceman](#a-newer-serviceman)).

**The container keeps a network of its own.** Two ports are published on the host's
loopback and nothing else — 3000 for the services, 3001 for the control page — so nothing is
open on the host's public address. tailscaled joins the tailnet from inside and hands the
connections it receives to 127.0.0.1 *in the container*, so a tailnet peer reaches serviceman
and nothing else on the host. `--net host` would make that loopback the host's own, and
then any port on the host would be a port on the tailnet.

**Its config is `data/serviceman.json`**, on the volume beside the logs and the secrets.
`bin/configure` writes a starting one when there is none, and a first run of the image does the
same when it finds none, with the two things below set; the file belongs to whoever owns
`data/`, not to root, and it is yours from then on. A path in it means what it means on the
remote that carries the service: serviceman in here runs nothing itself.

**The tailnet is a way in, and a proxy is the way out.** tailscaled runs in userspace mode, so
nothing serviceman dials goes through it: from in here a tailnet address is not routed and a
tailnet name does not resolve. tailscaled also runs a proxy on the container's own
`127.0.0.2:1055`, published nowhere and out of the tailnet's way (what the tailnet sends in is
dialled to `127.0.0.1`), and `TAILNET_PROXY` points serviceman at it. Its calls to
Logline go that way, so Logline's address may be a tailnet IP or a `*.ts.net` name. Nothing else
serviceman does uses it.

**Each build takes the newest tailscale.** The binaries come from the `tailscale/tailscale:stable`
image, and `bin/build` builds with `--pull`, so every build fetches the newest stable release,
and the newest `node:26-alpine`, for the host's own architecture.

Four things follow from that network, and the image handles all four:

**A published port does not arrive on the container's loopback.** So both doors bind
`0.0.0.0` inside, where docker forwards to. What may reach them is decided outside, by
`-p 127.0.0.1:...` on the host.

**The control page is `exposed`.** A forwarded request is a stranger to serviceman, however
local it was on the host, and without `exposed` the control page answers 404 to strangers.
Its wall is the `127.0.0.1` in `-p 127.0.0.1:3001:3001`. Take `exposed` out of the config to
have the control page over the tailnet only — those connections *do* arrive on the loopback in
here, so they are let in.

**A name under `.localhost` answers this computer only.** A browser sends such a name to its own
computer and nowhere else, so one that comes from the tailnet was typed by hand. In here the
doors are the other way round from a remote's: the tailnet arrives on the container's loopback
(the image sets `SERVICEMAN_LOOPBACK=tailnet`), and this computer through the published port,
which `bin/run` binds to the host's loopback and says so (`SERVICEMAN_PUBLISHED=loopback`). A
tailnet device that asks for `va.localhost` gets the 404 of a name serviceman does not know; on
the tailnet an app is reached at its name under the apps domain
([on your tailnet](config.md#an-app-sent-to-serviceman)). A `docker run` of your own without
`SERVICEMAN_PUBLISHED` answers a `.localhost` name to nobody, since serviceman cannot see where
its port was published. A load test from a remote still reaches one: its requests bring the key
of their run. The control page has its own wall, its token, and stays as it is.

**An agent on the host reaches it through a socket, not a port.** The socket is a file, and a
file in the container is nowhere — so mount the folder it should live in and point
`control.socket` at it:

    docker run … -v $HOME/repos:/repos …            # added to the docker run in bin/run
    "control": {"socket": "/repos/serviceman.sock", "socket_mode": "0666"}

Then an agent anywhere on that host — in another container with the same folder mounted, or
on the host itself — dials `--url unix:///…/serviceman.sock` and no port is opened for it.
The socket is made by root inside the container, so `0600` would refuse an agent running as
anybody else; the folder above it is the real gate, and `~/repos` is not a folder strangers walk
through. That agent is what carries the services of this host — serviceman in here starts
nothing itself, so it needs no docker socket and no docker command.

| Volume                | What is in it                                             |
|-----------------------|-----------------------------------------------------------|
| `/app/data`           | `serviceman.json`, the config; the logs, tailscaled's in `tailscaled.log`; the secrets |
| a folder of yours     | Where the control socket lands, for agents on the host |
| `/var/lib/tailscale`  | The tailscale identity of this host. Keep it.          |
| `/var/run/serviceman` | The control socket, for an agent on the host itself    |

| Variable                 | What it does                                                             |
|--------------------------|--------------------------------------------------------------------------|
| `TS_AUTHKEY`             | Joins the tailnet with no hands. Without it, `docker logs` has the link. |
| `SERVICEMAN_OWNER_TOKEN` | The owner's token of the control page, instead of `data/owner.token`.    |
| `SERVICEMAN_PUBLISHED`   | `loopback`: the doors are published on the host's loopback alone, so what comes through them is this computer. `bin/run` sets it. |
| `TS_HOSTNAME`            | The name on the tailnet. Default `serviceman`.                           |
| `TS_SERVE`               | `1` puts `tailscale serve` in front, so the address is **https**.        |
| `TS_EXTRA_ARGS`          | More for `tailscale up` — `--advertise-tags=tag:server`, and the rest.   |

`bin/run` hands the first two to docker by name, from your environment, so neither value stands on
its command line; a container's environment is still readable by whoever may run `docker
inspect`, so prefer `data/owner.token`, made by serviceman and readable by you alone, over
`SERVICEMAN_OWNER_TOKEN`.

A first run writes `data/serviceman.json` if there is none; after that the file is yours and
nothing here writes over it. Every start reads it and says what will not work in a container —
a door on the loopback, a control page that is not `exposed`, a control socket nothing outside
can open.

**One thing worth deciding.** The control page answers on the tailnet like everything else, so
everyone on your tailnet can open it — `"control": {"port": null}` leaves it on its socket only.
The services of the host itself are the **agent**'s to run: it needs only node and docker,
and it dials the control socket in `/run/serviceman`.

## systemd

    [Unit]
    Description=serviceman
    After=network.target

    [Service]
    WorkingDirectory=/srv/serviceman
    ExecStart=/srv/serviceman/bin/run
    Restart=always
    User=serviceman

    [Install]
    WantedBy=multi-user.target

`Restart=always` is safe: serviceman adopts the containers that are already running, through
the agents that dial in again.

## A newer serviceman

serviceman never looks for a newer version, nor puts one in by itself. In its folder, this says
what a newer one has; with nothing printed, yours is the newest:

    git fetch && git log --oneline HEAD..origin/main

Three steps put it in:

1. `git pull` brings the source.
2. `bin/build` makes the image anew. What runs goes on meanwhile.
3. Start it again: press Ctrl+C and run `bin/run`; one left running by a compose file wants
   `docker compose up -d` in the folder of that file, and one under systemd
   `sudo systemctl restart serviceman`.

`data/` stays as it is, with the config, the tokens and the logs. While serviceman is away, the
remotes' own doors go on answering and what runs there goes on running; what comes in at
serviceman's own address answers again once it is back. An agent older than the one it brings
fetches that one by itself as it dials in
([Newer agents find their way over](remotes.md#newer-agents-find-their-way-over)).

## What is reachable, and by whom

Nothing is open until the config opens it.

| Door                                        | Bound to      | Who is answered                                |
|---------------------------------------------|---------------|------------------------------------------------|
| The services, `listen`                      | `127.0.0.1`   | Anyone who reaches the address; a name under `.localhost`, this computer only. |
| The services, `listen.socket`               | a file        | Anyone who may open the file.                  |
| The control page, `control.socket`          | a file        | Anyone who may open the file, mode `0600`.     |
| The control page, `control`                 | `127.0.0.1`   | This host only, over either port.           |
| The remote link, `/api/v1/remote`           | with `listen` | Anyone holding that remote's token.            |
| The agent file, `/api/v1/agent.js`          | with `listen` | Anyone. It is public code and holds no secret. |
| serviceman-mcp, `/api/v1/serviceman-mcp.js` | with `listen` | Anyone. It is public code and holds no secret. |

To serve the public, widen the service port and put TLS in front:

```json
"listen": {"host": "0.0.0.0", "port": 8080}
```

The control page stays closed to the outside even then. It starts and stops services, edits
the config, holds the remote tokens and **opens a shell on every remote with an agent**, so it
answers the serviceman host and nobody else. Asked from anywhere else it is a 404,
over either port, exactly like an address no service claims.

### A token for every caller

Even on this host, and through the control socket, nothing gets in without a token:

- **The owner's token** may do everything. serviceman makes it the first time it starts and
  keeps it in `data/owner.token`, readable by you alone; `bin/owner-token` prints it.
  `SERVICEMAN_OWNER_TOKEN` gives one of your own instead, and then no file is written. The page
  asks for it once and keeps it in a cookie only its own requests carry: never sent on to a
  service, and marked `Secure` when the page came over https; **Sign out** is
  `DELETE /api/v1/session`.
- **An agent's token** is made on the page's **Tokens** tab, for an agent or a program: a
  label, the remotes it sees, and its rights on them, given by section (the table below). A
  section stands at one of its levels, and the line beside it says what whoever holds the token
  may then do, the same words as on the token's own page; **Read-only** puts every section
  at Read and Terminals at None. **Custom rights**, closed at the end of the form, has them one by
  one, for a script, which goes by their names, and for less than a level gives: a section given a
  part of a level has none pressed, and its line says what that part is. A token keeps the rights it has
  until a level is pressed. The reads of its remotes are `status`, `metrics`, `processes`, `ports`,
  `disks`, `packages`, `containers` and `vulnerabilities`. `files_read` lists, reads, downloads
  and watches the files of its remotes within **its folders** (`~/projects`, `~/notes`,
  the same on each, `~` that remote's home; the first is where it starts), and `files` writes
  them too, the file manager whole: the remote's agent resolves every path, links included,
  and refuses whatever lies outside them, so neither `../` nor a link that leads out gets past
  it. A folder not there yet lists empty and is made by the first write into it. Copies
  between remotes stay the owner's. `terminals` lists, makes, joins, signals and ends the kept terminals of its
  remotes, a shell on each of them that goes anywhere, so treat such a token like an ssh key
  to them. `terminals_fenced` does the same with terminals of its own, each in a fence: it sees the
  token's folders and the remote's programs, and nothing else of it
  ([A fenced terminal](#a-fenced-terminal)). `versions` sends a new version of an app folder on its remotes, as a zip
  (`PUT /api/v1/services/<name>/zip`,
  [A new version of an app folder](config.md#a-new-version-of-an-app-folder)): what it sends
  runs there as the app, so it is a key to those apps, and the answer to one that failed holds the
  last lines it printed. Ticked by itself it asks which app folders it
  is for, **all app folders** a tick of its own (in the API, `services` left empty), and a
  service's page makes one for that service alone, **Make a token for …**, with the curl line
  beside it. `apps` sends an app of files, a new one or a new version
  (`PUT /api/v1/apps/<name>`, [An app sent to serviceman](config.md#an-app-sent-to-serviceman)):
  a page served at an address of its own, which serviceman writes into the config for a name it
  has not seen; it touches no remote and no other kind of service. It adds an app on a socket
  too, on a remote it sees alone and at the socket named after the app, and lists the apps it
  may send to (`GET /api/v1/apps`); `apps_read` lists every app, those on its remotes too, and
  sends none. `app_folders` makes small web apps on its remotes and gives them their new versions
  (`PUT /api/v1/apps/<name>/folder`,
  [An app put on a remote in one call](config.md#an-app-put-on-a-remote-in-one-call)), sets
  [their variables](config.md#the-variables-of-an-app), whose values it cannot read back, copies them
  [from one of them to another](config.md#the-variables-another-app-has), gives them
  [another name](config.md#another-name-for-an-app), lists them, and starts, stops and removes them.
  It [puts back](config.md#an-app-removed-and-put-back) an app it made and that was removed, in the
  folder that one left, `data/` in it, and is refused the folder of any other. An app it makes runs in a
  container that sees the app's own folder and nothing else of the remote's disk, but what it sends is
  a program that runs there and reaches the network from there, and, where it asks for them and the
  remote keeps them open, the processor's virtualization, `/dev/kvm`, and the video card
  ([a device of the remote](config.md#a-device-of-the-remote)). Sent `beside` an app, a new one goes
  on the [boards](config.md#app-boards) that have that app, one the token need not see, and so answers
  at its name on the remotes they are published on, which it need not see either; the answer names
  those boards. It reads and changes no board otherwise.
  **Create** in Apps gives both rights and keeps them to the apps the
  token makes: another's is refused, the owner's or another token's
  ([Apps from a coding agent](mcp.md#the-token)). **Write** does not: every app of files is its to
  replace and every app folder on its remotes its to update, and those run in an image its to start,
  stop, rename and remove, and their variables its to copy, yours among them. An app of files or on a
  socket is removed by you, whoever made it.
  `forwards` reads and writes the [forwards](config.md#forwards)
  between its remotes, both ends on them (`GET` and `PUT /api/v1/forwards`), and leaves every
  other forward as it was: a way to whatever listens on their loopback and in their sockets, as
  `ssh -L` is, so it is a key to those; `forwards_read` reads them and writes none. It can be
  copied once, drawn as dots even then, and only its hash is kept, in
  `data/control_tokens.json`. It never touches a secret, another remote, the config but the
  forwards between its remotes and the apps it makes, or a service but those it may send to, and
  opens no other shell. A click on its row opens its page, with [what it did](#what-each-token-did).
  Its label, remotes (**All remotes**, those added later too, is one tick), rights, folders
  and apps are changed there in place, one **Save** for all of them, the token staying the same;
  **Rotate…** gives it a new value, copied once, the old one refused at once; **Revoke…** ends
  it. What a revoked or rotated token holds open is cut at once (an open shell, a folder watch,
  an upload half sent), and so is what an edit takes from it, an upload when `files` becomes
  `files_read` among them; the forwards it asked for are disabled when it is revoked or may no
  longer hold them, `forwards` made `forwards_read` among them, saying whose they were. Its
  kept terminals go on running on their remotes, out of its reach.

The sections of **Rights** and the rights each level gives, as `POST /api/v1/tokens` and
`PUT /api/v1/tokens/<id>` take them in `rights`; a script names the rights it wants, any of
them:

| Section   | Read                                                                                            | In between                                                                            | Write                                                          |
|-----------|-------------------------------------------------------------------------------------------------|---------------------------------------------------------------------------------------|----------------------------------------------------------------|
| Remotes   | `status`, `metrics`, `processes`, `ports`, `disks`, `packages`, `containers`, `vulnerabilities` |                                                                                       | none: what changes a remote stays the owner's                  |
| Files     | `files_read`, within its folders                                                                |                                                                                       | `files`, within its folders                                    |
| Terminals | none: a shell writes                                                                            | **Sandboxed:** `terminals_fenced`, in its folders; `fence_with`: `internet`, `ai-box` | `terminals`                                                    |
| Apps      | `apps_read`                                                                                     | **Create:** `apps` and `app_folders`, with `"apps_own": true`                         | `apps`, `app_folders` and `versions`, with `"apps_own": false` |
| Forwards  | `forwards_read`                                                                                 |                                                                                       | `forwards`                                                     |

A read alone is under the right that writes the same things, and that right holds it too: a
token with `files`, `apps` or `forwards`, as every token made before the reads alone were,
reads and writes as it did. The list of the apps is under two: with `apps` it has the apps of files
and on a socket, with `app_folders` those on its remotes, with `apps_read` all of them. A route
says the right it needs, and the right or rights it is under, in `control_route_right.js` and the
modules' manifests.

A caller sends its token with every request:

    curl --unix-socket data/serviceman.sock -H "Authorization: Bearer $TOKEN" http://localhost/api/v1/status

An agent's status is its own: its remotes and what runs on them, nothing of the config. Every
route says which right it needs in one table (`control_route_right.js`); a route that says
none, one added later included, is the owner's alone. The agent file, serviceman-mcp's file
([Apps from a coding agent](mcp.md)), the installer and an agent dialling in with its remote
token need no token of the control door.

Reach it from your laptop with an SSH tunnel:

    ssh -L 8081:127.0.0.1:8081 you@the-host

If you would rather put your own wall in front — an authenticating proxy, a VPN — say so:

```json
"control": {"exposed": true, "names": ["ops.example.com"]}
```

`exposed` lets other callers in; `names` adds the hostnames that proxy asks by. serviceman
prints a line at startup when `exposed` is on, so it is never a surprise. Without it, a
hostname pointed at 127.0.0.1 by someone else's DNS gets nowhere either: the control page
answers its own names only.

Set `"control": {"host": null, "port": null}` to switch it off completely, or
`"control": {"shell": false}` to keep the page and close the shell door alone.

### What each token did

A token's page has its **History**: every use of it, the newest first, those it was refused among
them. The chart over it has a bar a day, and a day opens into its hours; the chips, the find box
and what is picked in the chart leave a part of it, and a click on a use says all there is of it.
The same command again within ten minutes is added to the row it has, `×1,440`, so a program that
polls does not hide what it did besides.

- **Kept of each use:** when, the request as it was sent and what it did in words (`Make the
  folder ~/notes/2026`), what was asked for in its body, the right and the remote, the answer with
  the words of an error, how long it took, the bytes each way, the address it came from, the program
  that asked (its `User-Agent`), and the group its lines have in [serviceman's log](logs.md). What
  stays open, a terminal, a folder watched, a big file, is there while it lasts, and says why when
  it was cut.
- **Of a terminal it joined, everything it showed,** and every line entered in it, a use of its own:
  [The terminals a token joined](#the-terminals-a-token-joined).
- **Never kept:** the token itself, the files it brought and took, and the answers. An env is kept
  by its names, and a value under a name such as `password`, `token` or `key` as `***`.
- **For how long:** as long as a token's history takes less than 256 MB, some millions of uses;
  past that the oldest go. A token revoked leaves its history for 90 days, under **Revoked** on
  **Tokens**: what a leaked one did can still be read. Uses before serviceman kept a history are
  not in it.

It is files, in a folder a token, `data/token_uses/<id>/`, readable by you alone: `<time>.jsonl`, a
line of JSON a use, packed as `<time>.jsonl.gz` once it is 2 MB and the next one is begun; and
`counts.json`, how many there were in each hour of the last 400 days, written once a minute and
as serviceman stops. The id is in the address of the token's page. They can be read without
serviceman:

    zcat -f data/token_uses/<id>/*.jsonl* | grep mkdir

A line has these, without those there is nothing to say of; one open longer than a second has a line
as it opens too, `"open": true`, with the same `id`:

| Field                          | What it is                                                                    |
|--------------------------------|-------------------------------------------------------------------------------|
| `id`, `at`                     | The use, and when it was asked, in UTC.                                       |
| `method`, `path`, `upgrade`    | The request; `upgrade` is `websocket` for a terminal joined.                  |
| `asked`                        | What its body asked for: the fields the route takes, no others.               |
| `right`, `remote`              | The right it needed and the remote it was for.                                |
| `status`, `error`              | The answer, and what an error said.                                           |
| `refused`, `cut`               | `true` when it was past the token's rights; why it ended before it was done.  |
| `ms`, `in`, `out`              | How long it took, the bytes that came and the bytes that went.                |
| `from`, `agent`, `group`       | The caller's address, its program, and the group in serviceman's log.         |
| `recorded`, `not_recorded`     | Of a terminal joined: from when it is recorded, and why some of it is not.    |
| `terminal`, `typed`            | Of a line entered in one: the `id` of the use that joined it, and the line, or how many characters were typed where. |

A history is the owner's to read: no token reads one, its own among them.

### A fenced terminal

A token with `terminals` has a whole shell: whatever the remote's user can read and do, it can. One
with `terminals_fenced`, **Sandboxed** in the section Terminals, has a shell in a world of its own:

| It has                                                                          | It does not see                                                          |
|---------------------------------------------------------------------------------|--------------------------------------------------------------------------|
| Its folders, to read and write, at the same path as on the remote               | Any other file: the rest of the home, the other disks, `/opt`, `/srv`, `/var` |
| The programs of `/usr`, to run, and what they need of `/etc`                    | What is installed in the home, `nvm`'s node or `~/.local/bin`            |
| The processes it started                                                        | Any other process of the remote                                          |
| A home and a `/tmp` of its own, in memory, empty at each start                  | Your keys and your ssh agent, `sudo`, docker, systemd                    |
| The internet, when **internet** is ticked, `"fence_with": ["internet"]`         | This remote's ports, those of the hosts near it and of the tailnet       |
| `~/ai-box/bin/run`, when it is ticked, `"fence_with": ["ai-box"]`               | podman, your own boxes ([ai-box from a fence](#ai-box-from-a-fence))     |

So an agent that needs `sudo` or docker cannot work in one: it gets the whole of the terminals, or none.

**What it writes in its folders stays there, and you may run it later, outside the fence:** a script, a
hook in `.git`, a `package.json`. Look at what it changed before you do.

Its folders are there already: one that is not is refused, with the `mkdir` that makes it. So is a
whole home, since a fence around it would keep nothing apart. The token lists, joins, signals and ends
the terminals of its own fence and no others, and what it does in them is recorded as below. On the
remote's page they are among the rest, marked **sandboxed**, and say whose they are. Once the token's
folders or what is with them are changed, what it holds open is cut, and a terminal opened before that is
refused to it until it is ended and opened again.

**The remote makes the fence itself,** with bubblewrap, and pasta brings the internet into it. The
token's form asks each remote ticked whether it can, and where one cannot, it gives the command to run
there once:

    sudo apt-get update && sudo apt-get install -y bubblewrap passt

From Ubuntu 24.04 on, a program may make no fence until a file of AppArmor's says so. Where there is
none, the command writes it too: `/etc/apparmor.d/bwrap`, and in 24.04 `/etc/apparmor.d/pasta`, which
newer versions bring with pasta. The remote's agent is one that knows of fences; an older one is
asked for no such terminal, and its page says how it updates.

Nothing in the fence asks serviceman for anything. It is one file in the agent's folder, written there
the first time a remote is asked, and it runs by hand as well, and shows what whoever holds the token
sees:

    python3 ~/serviceman-agent/fence.py ~/notes
    python3 ~/serviceman-agent/fence.py --internet ~/notes -- npm test

#### ai-box from a fence

[ai-box](https://github.com/vbarbarosh/ai-box) opens a coding agent in a box on one folder, and podman,
which makes the box, does not run in a fence. With `~/ai-box/bin/run` ticked, the line you enter works in
there too:

    ~/ai-box/bin/run claude
    AGENTDIR=~/notes/agent GIT=commit ~/ai-box/bin/run claude

It asks a program outside the fence, a door, for the box, and the door starts the remote's own
`~/ai-box/bin/run` with the same words at the same terminal:

- **On the fence's folders alone:** the one it is entered in, and those `AGENTDIR`, `AGENTS`, `REPOS` and
  `SOCKETS` name. Your `~/repos` and `~/sockets` are not in the box, though ai-box puts them in yours.
  Before anything runs in it, the door asks the kernel what the box has mounted: one with a folder that is
  not the fence's, swapped for a link while the box was made, is removed.
- **With the internet, and no host near:** neither this remote's ports, nor those of the hosts
  near it and of the tailnet. The box has it with **the internet** ticked or not, or Claude in it could not
  answer.
- **With a Claude sign-in of its own.** ai-box keeps the sign-in and the conversations of all its boxes in
  one folder, which every box reads. Those of a fence have a folder of their own, `ai-box/<token>` in the
  agent's folder: sign in once, in the first of them. The folder stays when the token is revoked, and may
  be deleted then.
- **`GIT=commit` commits as you do,** under your name. `push` and `pull` have no key of yours there and
  fail: the pushes stay yours. Git runs for them in a fence of its own, since the settings of a repository
  name programs to run, and the repository is the agent's to write.
- `PROXY`, `TOR` and `GPU` are refused. When the terminal ends, its boxes end.

ai-box has to be there and built, its folder in none of the token's, and the agent of the remote run as
you, not as root: the form says what is missing, with the command. The door is a file beside `fence.py`,
`ai_box_door.py`, and runs by hand with it:

    python3 ~/serviceman-agent/fence.py --ai-box ~/serviceman-agent/ai-box/mine ~/notes

### The terminals a token joined

A token's shell does whatever is typed in it, so what it did there is recorded whole,
by serviceman, as it passes through it: neither the remote nor whoever is in the terminal has a
hand in it. The page of the use that joined the terminal plays it: Play, the speed, a line to move
along with a mark for each line entered, and those lines beside it, each a way to its moment. Waits
longer than two seconds are cut to two, until that is unticked. One still open plays what there is
so far. Your own terminals, joined with the owner's token, and shells in containers are not
recorded.

**On the serviceman host,** a shell whose user can open `data/`, or run docker,
reaches these files too: it could change them, and read the owner's token beside them. Give a token
terminals there only when you would give it that, or fenced ones, in folders that do not hold `data/`.

**Whatever the terminal showed is in the recording:** a file printed in it, a key shown by `env`,
what a program drew. What is typed is not kept as typed, only as the terminal shows it, so a
password typed at a prompt that hides it, `sudo`'s or `ssh`'s, is not in it; one typed where it can
be seen, in a command among them, is.

**Each line entered is a use of its own** in the token's history, found by the find box as any other:

| What was typed                                     | What its row says                                                      |
|----------------------------------------------------|------------------------------------------------------------------------|
| A command, however it came to be: letter by letter, with the arrow up, with Tab, pasted | The line as the terminal showed it when Enter was typed: `npm test`. |
| A line in a program with a box of its own to type in, a coding agent's | The text typed, once the program shows it. |
| Something the terminal did not show                | How much, and at which prompt: `14 characters typed, not shown, at "[sudo] password for user:"`. |
| A line given up                                    | `"rm -rf old", then Ctrl-C`.                                           |
| Keys a program takes one by one, an editor or a pager | `5 keys, seen in the recording`: what they did is in the recording. |

An arrow or a Tab pressed while another command still runs is told as the terminal shows it then,
`^[[A`: the command it brings back is in the recording.

It is files again, in `data/token_terminals/<id>/`, readable by you alone:

- `<use>.<time>.cast.gz`, the recording: [asciicast v2](https://docs.asciinema.org/manual/asciicast/v2/),
  what was shown and the terminal's sizes, each with its time. A new part is begun past 8 MB of
  it unpacked, and each plays by itself. What was shown is in it a second later, so it can be read
  while the terminal is open, and is there should serviceman be killed.
- `commands.log`, a line for each line entered: the time in UTC, the remote, the terminal, and the
  line after a `$`, or what is said of it after a `*`.

Both are read without serviceman:

    grep 'npm' data/token_terminals/<id>/commands.log
    tail -f data/token_terminals/<id>/commands.log
    zcat data/token_terminals/<id>/<use>.<time>.cast.gz > one.cast
    asciinema play -i 2 one.cast

**Download** on the page gives all the parts as one file.

A program that redraws its screen ten times a second takes about 40 KB a minute, 60 MB a day; a
shell that waits takes nothing. The recordings of all tokens together take 10 GB at most: past
that the oldest parts go, whoever's they are, and `commands.log` stays whole. A token's page says
under its History how much its own take. They go with the history of a revoked token, 90 days
after. When one cannot be written, its disk full, the terminal goes on: its use says **not
recorded** and why, and so does [the log](logs.md).

## The control API

Everything the control page does, it does through these. They all answer this host only,
they all want a token (above), and they all live under `/api/v1/` — on the control port, or on
the control hostname over the service port.

| Call                                     | What it does                                    |
|------------------------------------------|-------------------------------------------------|
| `GET /api/v1/status`                     | Every service, every remote, and the log.       |
| `GET /navplace`                          | Every service with an address, as a NavPlace collection. |
| `GET /api/v1/config`                     | The config file as text, with its hash.         |
| `POST /api/v1/config/check`              | Read a config and say what is wrong with it.    |
| `POST /api/v1/config`                    | Write it, and apply it to the running services. |
| `GET /api/v1/forwards`                   | The forwards, as the config file writes them, and where serviceman's own sockets come from; a token's, those of its remotes. |
| `PUT /api/v1/forwards`                   | Write them back whole, and tell the remotes.    |
| `POST /api/v1/services`                  | Add a service.                                  |
| `PUT /api/v1/services/<name>`            | Reshape one.                                    |
| `DELETE /api/v1/services/<name>`         | Take one away.                                  |
| `POST /api/v1/services/<name>/start`     | Start it now.                                   |
| `POST /api/v1/services/<name>/restart`   | Stop it, then start it again, as one ask.       |
| `POST /api/v1/services/<name>/stop`      | Stop it now.                                    |
| `POST /api/v1/services/<name>/update`    | Fetch the program again, then start it again.   |
| `POST /api/v1/services/<name>/pull`      | Fetch its images again; remake what runs on an older one. |
| `GET /api/v1/services/<name>/uptime?since=` | [Uptime](config.md#when-a-service-ran): when it ran, slept or failed since a time in ms, and why. |
| `GET /api/v1/apps`                       | The apps a caller may send to, or with `apps_read` see: [of files, on a socket](config.md#an-app-sent-to-serviceman), and [on a remote](config.md#an-app-put-on-a-remote-in-one-call). |
| `PUT /api/v1/apps/<name>/folder?remote=&image=&devices=&beside=&env_of=` | [An app put on a remote](config.md#an-app-put-on-a-remote-in-one-call), or its new version: the zip of its folder as the body, its variables in the header `X-App-Env`, and those [another app has](config.md#the-variables-another-app-has) by its name. |
| `PUT /api/v1/apps/<name>/env?of=`        | Set [the variables of an app](config.md#the-variables-of-an-app): `{"APP_URL": "https://example.com"}`, `null` to take one away, and with `of` copy those another app has. It answers their names. |
| `PATCH /api/v1/apps/<name>`              | Give such an app [another name or title](config.md#another-name-for-an-app): `{"name": "pad"}`. |
| `DELETE /api/v1/apps/<name>`             | Take such an app away; its folder stays on its remote. |
| `GET /api/v1/services/<name>/move?to=`   | What [moving it to another remote](config.md#moving-a-service-to-another-remote) would do; `folder` and `use` as below. |
| `POST /api/v1/services/<name>/move`      | Move it there: `to`, `folder`, `use`.           |
| `DELETE /api/v1/services/<name>/move`    | Stop the move; it goes back.                    |
| `POST /api/v1/services/<name>/move/left` | Delete what it left on `machine`, or with `delete` false keep it there. |
| `GET /api/v1/image-ports?image=&remote=` | What ports an image says it exposes, asked of that remote's docker. |
| `POST /api/v1/remotes`                   | Add a remote.                                   |
| `PUT /api/v1/remotes/<name>`             | Reshape one.                                    |
| `DELETE /api/v1/remotes/<name>`          | Take one away, unless a service names it.       |
| `GET /api/v1/remotes/<name>/hardware`   | [What it is made of](remotes.md#its-hardware), read on it now; the last answer with `away: true` while it is away. |
| `POST /api/v1/remotes/<name>/devices/open` | Open a device it keeps closed to the apps on it: [`{"device": "/dev/kvm"}`](remotes.md#devkvm-for-its-apps), or `"gpu"`, [its video card](remotes.md#the-video-card-for-its-apps). |
| `GET /api/v1/tokens`                     | The agents' tokens, what each may do and when it was last used; those revoked whose history is kept. |
| `GET /api/v1/fence_check?remote=&folder=&with=` | Whether remotes can make [a fence](#a-fenced-terminal) around these folders; `with=internet` and `with=ai-box` ask for one with them. `remote` and `folder` come as many times as there are. It answers each by its name, `{"laptop": {"said": null, "command": null}}`, or why not and the command that mends it. |
| `GET /api/v1/tokens/<id>/uses`           | [What a token did](#what-each-token-did), the newest first, and its uses by hour. `show` is `all`, `changes`, `refused` or `failed`, `find` some words, `from` and `to` times in ms, `limit` how many, `hours_from` a time in ms to count the hours from; `before`, as the last answer gave it, is the next page. `kept` and `terminals` say where its history and the recordings of its terminals are, how much they take and since when. |
| `GET /api/v1/tokens/<id>/uses/<use>`     | One use of it, by its `id`.                     |
| `GET /api/v1/tokens/<id>/uses/<use>/recording` | What there is of the [recording](#the-terminals-a-token-joined) of the terminal this use joined: its `parts`, from when to when each goes, the `lines` entered, and whether it goes on, `open`. |
| `GET /api/v1/tokens/<id>/uses/<use>/recording/<part>` | One part of it, unpacked: asciicast v2, `application/x-asciicast`. |
| `GET /api/v1/tokens/<id>/uses/<use>/recording.cast` | All of it as one asciicast.                |
| `GET /api/v1/shell?service=&slot=`       | A websocket into a container.                   |

Three doors under the same prefix are not part of it: `GET /api/v1/agent.js` hands the agent to
anyone who asks, `GET /api/v1/serviceman-mcp.js` hands out serviceman-mcp the same way, and
`GET /api/v1/remote` is where an agent dials in with its token.

## What a visitor learns

A visitor whose service is down gets a page that says it did not answer, and nothing else —
no ports, no container names, no docker output, no remote names. The reason goes to the log
and to callers from this host. The one address a visitor may poll,
`/__serviceman__/status.json`, answers the phase and how far a start is, and of a failure the
same short line as the page, with no output of the program; the reason and the output go to
callers from this host, as the page's do.
