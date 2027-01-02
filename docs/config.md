# Config

serviceman reads one JSON file, `data/serviceman.json`: `bin/configure` writes a starting one
when there is none, and `bin/run` hands it to the image. Every relative path inside the file is
read against the folder the file lives in. Run on the remote itself, `node src/main` takes the
path from the command line, from `$SERVICEMAN_CONFIG`, or it is `./serviceman.json`.

    node src/main                                # ./serviceman.json
    node src/main /etc/serviceman.json
    node src/main data/serviceman.json --check   # read the config, report what is wrong, exit

`--check` refuses a config that would only fail at the first request: an unknown type, a
missing image, a hostname written twice, a duration nobody can read.

## Edit from the control page

Services are created and reshaped on the control page itself. **New service** stands in a card of
its own, as every form that makes something does: one step a screen, the steps in a band above
keeping each answer, a click on one going back to it, and **Back**, **Show serviceman.json** and
**Next** in a bar at its foot, with why **Next** waits beside it. **One page** beside **Steps** puts
every step on one page with a **Summary** of what **Create** makes beside them, **Cancel** and
**Create** right under it: that side stays in view however long the steps are; the switch keeps
every answer. **Type** is a tile each:

| Tile             | What it takes                                                                          |
|------------------|----------------------------------------------------------------------------------------|
| **Image**        | A docker image, run on a remote.                                                       |
| **App folder**   | A folder with `bin/run` or a compose file, or a zip of it, sent to a remote.           |
| **Command**      | A line that runs a program on a remote.                                                |
| **Static files** | A folder of files on the serviceman host, which serviceman serves itself.              |
| **Database**     | Opens [Databases](databases.md).                                                       |
| **Socket**       | An app that listens on a socket file: [on a socket](#something-listening-on-a-socket-file). |
| **External**     | What answers already at a `host:port`; serviceman neither starts nor stops it.         |

Then where it comes from (the image, the folder, the line that runs it, the socket, or where it
answers already); the **Remote** for what runs on one, a tile each with whether it is online, what it
is, how many services it runs and its free memory of all, with a meter of it, and **Add remote**,
which comes back with that remote picked; the **Address** and its **Auth**, **None** (anyone) or
**Required** (signed in behind a wall); and **Review**, a row per answer with **Change**, and the rest
at serviceman's defaults. A **Create** serviceman refuses says why in red on Review, nothing written,
and the button becomes **Retry**.
**A docker image** asks for the image; the name comes from it
and the port defaults to the one the image names, or 80. On one remote, as one instance, **Create**
writes it there as a folder of its own, `services/<name>` as an app folder's, which docker
compose runs ([a folder of its own](#a-folder-of-its-own)): `compose.yaml`, its variables in `env`,
its volumes under `data/`; on a tag, a list of remotes or as several instances it runs with
`docker run`, from `serviceman.json`. A whole `docker run …` line pasted in **Image** fills the form. **An app folder** asks for the app's folder
on this computer, or a `.zip` of it: **Folder…** or **Zip…**, or either dropped on the
form. The folder must hold `bin/run`, which serves the app on the port it finds in `PORT`, and
may hold `bin/configure` and `bin/build`, which then run once before the first start, in that
order, as a fresh checkout is made ready: its install line is
`if [ -e bin/configure ]; then bin/configure; fi && if [ -e bin/build ]; then bin/build; fi`. The page reads it and
sends its files on **Create** to the remote, so the remote needs no `unzip`: a zip's files
keep their modes, and a folder's, which a browser hands over without any, run when they are in
`bin/` or start with `#!`. serviceman chooses where they go: `services/<name>` in the agent's
own folder, where everything the agent installs lives (`~/serviceman-agent/services/<name>`
for an agent installed as its user), and never a folder that holds files already. It stays
there when the service is removed, with the app's `data/`, which is the service's working space:
nothing ever merges into it or overwrites it, a new version included. A folder with a compose
file and no `bin/run` (`compose.yaml`, `compose.yml`, `docker-compose.yaml` or
`docker-compose.yml`) is sent the same way and becomes a docker service
[kept as a folder](#a-folder-of-its-own): the port inside is the one its compose file publishes
(`ports: ["127.0.0.1::80"]`), read on the page, and nothing runs before `docker compose up -d`.
One that publishes no port is said on the page, and nothing is sent. A folder already on the remote is
named in the whole form, as the program's working folder. The name comes from the folder or
the zip, and the port is the first one from 8080 that no other program is given and the remote does
not listen on. **A command** is the line that runs a program, on that same first free port unless one
is typed; the program finds it in `PORT`. **Static files** asks for the folder, from the folder of
`serviceman.json` unless it starts with `/`; an unknown path in it gets its `index.html`. **A socket**
asks for a name, where its app listens,
serviceman's own `data/` folder unless a remote is picked (or the form was opened from a remote's
page), and the socket file there, `data/sockets/<name>.sock` or `~/<name>.sock` on a remote unless
another is typed: serviceman passes every request into that file and never starts or stops the app
([something listening on a socket file](#something-listening-on-a-socket-file)). Each gets an
address made of its name unless one is typed; what runs on a remote, the first one there is, or
the one it was added from. **Change** under the rest, on Review, opens the whole form, every card,
with what the steps filled in, as does a problem no step shows; an address with a path strips
its prefix. A service's own
page says how it stands once, in its head: a pill with its time (`running · up 58s`,
`starting · 12s`, `restarting · 3rd time`), and the buttons that fit (Stop and Restart while it
runs, Start when it is stopped). When that wants a word, a line beside the pill says why: starting
(the port it waits for, how much of its image is here), stopped by you (when, how long it ran),
failed (how it ended and when, the starts in a row, whether serviceman stopped trying), restarting
over and over (how it ended the last time, the next try), a service that runs and does not answer
(why) and its remote offline (since when). What a line has no room for is a note at the foot of its
**Overview**, where it moves nothing as it comes and goes: its last lines, a bar, the port it
listens on in the place of its own, with **Logs** beside them.

- One that is always up and was stopped by you stays stopped until **Start**: neither a **Save** nor
  its remote coming back starts it.
- **Remote offline** loses nothing: its settings wait here, and serviceman takes it up as soon as the
  remote dials in again. **Remote not connected** is one only named so far: its page has the line to
  run there.
- **still running** is said of work done while the version before goes on answering, such as a new one
  on its way.
- **No response** of something serviceman does not start, an address already running, is for whoever
  starts it. For the rest the log says why, and **Restart** starts it again.

A new version or an image on its way is shown in the note too, with its bar. Its
head says how it runs: how long it is up, in its state, then its requests once it has an
address, and the CPU, memory and disk of the remote it runs on, the whole remote's and named so
(**Memory of server**), each with
its bar. Its **Overview** shows what no other tab shows: **Uptime**,
[its last seven days](#when-a-service-ran). The lines it prints are on its **Logs** tab, from
Logline, or the newest ones serviceman keeps where Logline has none. What runs and
its addresses are on its **Settings** tab, and a folder of files or an app already running,
which serviceman neither starts nor stops, has no Overview and opens there; its **Logs** tab has
[the visits to it](#the-visits-to-a-service).

**Settings** has every field in its place, to type in or press right there: **Runtime**,
**Lifecycle**, **Env**, **Addresses** with its **Auth**, **Name**. A card's **More** opens what is
seldom set, the timeouts, the type, the lines run before and after; a field that is set is in sight
without it. What holds nothing yet, **Storage and secrets**, **Instances**, **Port forwards**,
**GitHub**, is a card of one line below, with the button that adds the first one. What each field does:

| Field               | What it does                                                                                         |
|---------------------|------------------------------------------------------------------------------------------------------|
| **Runs in**         | **Host**, or **Docker**: the program in an image, its folder at `/app` ([its image](#an-image-as-the-environment)). |
| **Port**            | The port inside the image, or the one the program listens on. A program without one has no address and is always on. |
| **Remote**          | Where it runs. **+ fallback** adds the next one: it runs on the first that is online. `#tag` is any remote with the tag. |
| **Redirect**        | Sends its visitors to an address of its own, for an app whose sign-in or cookie needs one.           |
| **Callback**        | The address a provider's OAuth callback may name, on localhost.                                      |
| **Pre-pull**        | The image is fetched at once; off, at the first visit.                                               |
| **Init**            | **Docker** runs its own init as the first process, so a stop is faster; **Image** leaves that to the image, which one built on s6-overlay needs. |
| **Device**          | KVM for emulators, the video card for computing.                                                     |
| **Install**         | Runs once before the first start. A change of it empties the folder serviceman made, unless **Update** is set. |
| **Update**          | Runs when **Install** changes, in the folder as it is. Empty, **Install** runs again.                |
| **Before stop**     | Runs before each stop.                                                                               |
| **Uninstall**       | Runs at **Remove**.                                                                                  |
| **Type**            | Makes it another kind, with its name and addresses.                                                  |
| **Start**           | **On demand**, at the first visit, or **Always on**.                                                 |
| **Sleep after**     | Stops it after this much quiet.                                                                      |
| **Restart**         | What follows a program that stops by itself.                                                         |
| **Max retries**     | Starts that may fail in a row.                                                                       |
| **Start timeout**   | How long a start may take to answer.                                                                 |
| **Stop timeout**    | How long a stop may take before the program is killed.                                               |
| **Request timeout** | How long a request may wait for its answer; then it gets 504.                                        |
| **Address**         | A host, a host and a path, or `*.example.com` for every name under it.                               |
| **Strip prefix**    | The app gets `/x` where the visitor asked `/graphs/x`. Most apps answer 404 without it.              |
| **Volumes**         | Paths in the container that are kept. Every other file is lost when the container is made anew, which a change of its image, port, variables or volumes does. |
| **Secrets**         | The program reads each with `secrets <name>` ([Secrets](#secrets)).                                  |
| **Port forwards**   | Its port on another remote, as `ssh -L` brings it ([its port there](#its-port-on-another-remote)).   |
| **Concurrency**     | Requests one instance takes at once; the rest wait.                                                  |
| **Autoscale**       | Adds and stops instances by load ([Policy](#policy)). It needs **Concurrency**.                      |

A variable given by a call is kept apart from the config and keeps its name: it is emptied or taken
away here, not renamed.

Nothing is saved as you type. The first change brings a bar to the foot of the window that says each
by the label of its field (`port 8080 → 8090`, a variable by its name alone), with **Cancel**, which
takes all of it back, and **Save**, which writes all of it at once. A save writes the config file and
applies it, starts nothing stopped and restarts nothing running. What runs, where it runs and what it
keeps are taken at its next start: **Save and restart**, beside Save, restarts a running service
once on what was saved, and is greyed when there is nothing to restart it for; a stopped one stays
stopped and runs it at its next Start. Its addresses, its policy and its instances are taken at once; a new name stops it and
starts it again under that name. Only the fields you fill land in the file, and what no field shows
(`run_args`, `args`, `argv`, a key written by hand) stays in the file as it was. A service made
another kind loses what the kind it was alone reads (`run_args` and `args`, or `argv`).

A **Command** is one shell expression that `/bin/sh -c` runs as it is written: a command
written over several lines shows as it is, and one written on one line shows an option a line, each
line but the last ending in ` \`, which the shell reads as that same one line. A line changed is marked
with what it was, and Save keeps the lines as they are, never joined: a command not changed stays as
the file has it, and one typed takes the place of the program's `argv`. A program runs as its
remote's agent does, so its **User**, under **More**, is shown and not set (one run through
`sg <group> -c '…'` shows that as part of its command).

**Remove…**, the last card, takes a service out of the config. A container keeps running; a program
stops, its `uninstall` line runs, and the folder serviceman made for its install line is deleted. The
card says which before it asks.

Everything in this file has a place on that page: **Remote** is one, or a list of remotes and
`#tags` in the order they are tried, **Autoscale** turns the autoscaler on under **Instances**, and
**Pre-pull** says whether an image comes before the first visit or at it. A remote's tags
and the join token are written here alone, for now: the page shows neither.

For the edge cases the pencil opens the config file in a code editor. Its head names the
file and says **unsaved** while the text is not what the file holds.
Each `token` in it is drawn as dots and a number (`"•••••••••••• 2"`), and **Check** and
**Save** put it back as it was, wherever its block was moved; a token typed over the dots is
the new one. **Check** reads the text and reports what is wrong without touching anything.
**Save** writes the file and applies it the same way:

- A service whose definition did not change keeps running untouched.
- A new or changed service starts fresh; a changed one gets its container replaced at the
  next start.
- A service given another remote is stopped on the one it may run on no more, and starts on
  the new one at its next visit, or at once when it is always up. What it kept stays on the old
  one; a remote that is away is not asked, and the note of the save says what goes on there. To
  take its files along, [move it](#moving-a-service-to-another-remote).
- A removed service is no longer served. Its container keeps running; a program stops, and the
  folder serviceman made for its install line is deleted with everything in it. On a remote that
  is offline nothing can be stopped or deleted: the service leaves the config all the same, and
  what ran there goes on ([orphans](orphans.md)).
- `listen` and `control` are saved but wait for a serviceman restart.

A save is refused while the file on disk differs from what the editor loaded — someone
edited it in parallel. Press **Reload** and repeat the edit.

## The whole file

```json
{
    "listen": {"host": "127.0.0.1", "port": 8080, "socket": null},
    "control": {"host": "serviceman.localhost", "port": 8081, "bind": "127.0.0.1", "socket": null},
    "defaults": {"start": "on_demand", "stop_after_idle": "10m", "start_timeout": "120s"},
    "remotes": [],
    "services": []
}
```

| Field        | Default             | What it is                                                     |
|--------------|---------------------|----------------------------------------------------------------|
| `listen`     | `127.0.0.1:8080`    | Where the services are served: a port, a socket file, or both. |
| `control`    | see below           | Where the control page is.                                     |
| `defaults`   | see the table below | The policy every service starts from.                          |
| `remotes`    | `[]`                | The remotes that carry services. See below.                    |
| `logline`    | none                | Where the remotes send their logs. See **Logline** below.      |
| `load_tests` | `[]`                | What k6 is sent at. See **Load tests** at the end.             |
| `apps`       | none                | The domain an app sent to serviceman is named under, the apps' own ports, the wall in front of the page of apps and every app (`auth`), and where their tailnet links are said to be http (`http_said`). See **An app sent to serviceman**. |
| `services`   | required            | The list below.                                                |

### A socket file instead of a port

Either door can be a file on disk as well as a port:

```json
"listen": {"host": "127.0.0.1", "port": 8080, "socket": "run/services.sock"},
"control": {"host": "serviceman.localhost", "port": null, "socket": "run/control.sock"}
```

The services are answered by hostname through the file exactly as through the port:

    curl --unix-socket run/services.sock http://grafana.example.com/

A socket file needs no port and no address of its own, and `ssh -L /here.sock:/there.sock` moves
it between remotes — so the control page, or a whole set of services, can be reached from your
laptop with nothing open on the box, and an agent can dial in the same way
(`--url unix:///run/control.sock`). It is also the answer to fronting something with `socat`:
serviceman speaks the socket itself.

Who may open the file is who may knock, so `socket_mode` is the whole of its security — `0600`
by default, the owner and nobody else. A stale file from a serviceman that died is taken over; a
file something still answers on is left alone and serviceman refuses to start.

**Both doors are on the loopback until you say otherwise.** `listen.host` is the address the
services are served on; nothing outside the remote reaches them until it is widened, usually
to `0.0.0.0` behind a TLS terminator.

`control.host` is a hostname on the service port; `control.port` is a second port that serves
the control page and nothing else. Set either to `null` to close that door.

| Field         | Default     | What it is                                                                   |
|---------------|-------------|------------------------------------------------------------------------------|
| `host`        | see above   | The hostname that reaches the control page over the service port.            |
| `port`        | `8081`      | A port of its own for the control page. `null` closes it.                    |
| `bind`        | `127.0.0.1` | The address that port is bound to.                                           |
| `socket`      | none        | A socket file the control page also answers on. See below.                   |
| `socket_mode` | `"0600"`    | Who may open that file, and so who may reach the page through it.            |
| `exposed`     | `false`     | Answer callers other than this host. See below.                           |
| `names`       | `[]`        | Other hostnames the control page may be asked by, when something renames it. |
| `shell`       | `true`      | `false` keeps the page and takes the **Shell** button away.                  |

The control page reads and writes the config, opens shells inside containers and holds the
remote tokens. So it answers **the serviceman host** and nobody else: asked from
anywhere else, over either port, it is a 404 like any unknown address. Reach it through an ssh
tunnel, or set `"exposed": true` and put your own wall in front — serviceman says that out
loud at startup when you do. Even then every caller brings a token: the owner's, which
`bin/owner-token` prints, or an agent's made on the **Tokens** tab
([A token for every caller](deploy.md#a-token-for-every-caller)).

`control.names` only widens which hostnames it answers by, never which callers. A caller that
is not this host is still refused.

The **Shell** of a container asks the docker socket on the remote that runs it, through the
agent's link; the agent says where that socket is.

## Remotes

A remote is a computer that carries services — a VPS, or the serviceman host itself.
It runs the agent, which dials this host and waits for orders; serviceman itself starts nothing
and runs no docker. **New remote** on the control page writes this block for you. serviceman
never dials out, so the remote needs no open port, no public address and no key of yours.
[Remotes](remotes.md) has the whole story — installing the agent, a systemd unit, and what the
token buys.

```json
"remotes": [
    {"name": "vps1", "title": "Example VPS", "token": "0c0f…a91b", "tags": ["gpu", "eu"]}
]
```

| Field     | What it is                                                                            |
|-----------|---------------------------------------------------------------------------------------|
| `name`    | Lowercase letters, digits, `-` and `_`. The agent dials in under this name.           |
| `title`   | The name on the control page. Optional.                                               |
| `token`   | The secret the agent proves itself with. At least 16 characters.                      |
| `tags`    | What this remote is, for a service that asks for a kind of remote.                    |
| `machine` | Written by serviceman when a remote adds itself; see **A remote that adds itself**.   |
| `logs`    | `"all"` sends every container's output to Logline; `"off"`, the default, sends none. See **Logline**. |
| `log_dirs` | Folders whose files go to Logline as well, while `logs` is `"all"`: `[{"path": "/var/log/nginx/*.log", "service": "nginx"}]`. |

The token lets another remote run programs for you, so make it a real one:

    openssl rand -hex 32

On the other remote, with node installed:

    serviceman-agent --url https://serviceman.example.com --token 0c0f…a91b

The agent says what the remote has — cpu, memory, free disk, docker version — and repeats
the numbers that move every 5 seconds, from servermon's last line. This host pings it every 30 seconds for the delay,
and sends a megabyte there and back every ten minutes for the speed. A link that stops
answering is dropped; the agent dials in again, waiting 1s, then 2s, up to 30s.

A remote that keeps its name and its token keeps its link when the config is applied
again. Changing either drops the link, and the agent comes back with the new one.

### Forwards

A port or a socket file of one remote, brought to another, as `ssh -L` brings one: `from` is
where the service is, `to` is where it shows up. The remote at `to` listens; each connection
rides its link to serviceman and the other remote's link to `from`. No ssh and no key.
**Forwards**, on Home, writes this list for you.

```json
"forwards": [
    {"label": "Loki on vps1", "from": {"remote": "vps1", "port": 3100}, "to": {"remote": "laptop", "socket": "~/repos/loki.sock"}}
]
```

| Field         | What it is                                                                         |
|---------------|------------------------------------------------------------------------------------|
| `label`       | Any text of one line, up to 100 characters, one per forward. A config from before labels has `name`. |
| `from.remote` | The remote the service is on.                                                      |
| `from.port`   | A port there, on its loopback unless `from.host` names an address it reaches.      |
| `from.socket` | Or a socket file there.                                                            |
| `to.remote`   | The remote it shows up on, which listens.                                          |
| `to.here`     | Or `true` in place of `to.remote`: it shows up on serviceman itself, which listens. |
| `to.socket`   | A socket file there, `0600`: only the agent's user may open it. `~/` is that user's home. On serviceman itself, a path inside its state dir, written from it: `sockets/loki.sock`. |
| `to.port`     | Or a port on its loopback, `127.0.0.1`, and nowhere else.                          |
| `to.host`     | `0.0.0.0`, every address of its remote: a database server's public port alone, on its own remote ([Its port on the internet](databases.md#its-port-on-the-internet)). Left out on every other forward. |
| `off`         | `true` disables it: written down, and not listened for.                            |
| `by`          | Written by serviceman, never by hand: `{"token": "<id>", "label": "planner"}`, the token that asked for it, on a forward a token's `PUT` added or changed. The page shows it beside the label. |
| `service`     | The service it is part of, a program whose port it brings over ([Its port on another remote](#its-port-on-another-remote)). It goes with that service: renamed with it, taken out with it, its `from` moved with the remote the program runs on. The owner's alone: a token neither sees it nor writes one. Left out, the forward is one of its own. |
| `database`    | Or the database server it is part of, whose port it brings over ([Its port on another remote](databases.md#its-port-on-another-remote)), written by serviceman: its `from` is kept on the server's remote and port, and it is taken out with the server. The owner's alone, as `service` is. |
| `tls`         | A public port's: `true` speaks TLS with a certificate serviceman keeps for its server, its far end spoken to plainly. |
| `allow`       | A public port's: the addresses and networks it lets in, `["203.0.113.5", "10.0.0.0/8"]`, at most 50; left out, everyone. |

Both remotes run the agent, version 1.15 or newer; one that shows up on serviceman itself
needs it only on `from`. [Remotes](remotes.md#a-port-or-a-socket-from-one-remote-to-another)
says what happens while one of them is away, and [onto serviceman itself](remotes.md#a-forward-onto-serviceman-itself)
where its socket lands. Both ends may be one remote, an address it reaches brought to its own
loopback: its agent joins them itself, and serviceman carries none of it
([Both ends on one remote](remotes.md#both-ends-on-one-remote)).

A program reads the list with `GET /api/v1/forwards`, `{"forwards": [...]}` as this file writes
them, and writes it back whole, changed, with `PUT /api/v1/forwards`. A token with the
`forwards` right ([A token for every caller](deploy.md#a-token-for-every-caller)) gets the
forwards between its remotes alone, both ends on them, and the list it writes takes their
place: every other forward stays as it was, where it was. One with `forwards_read` gets the
same list and writes none, a `403`. Its forwards carry ports and sockets of
its remotes: one onto serviceman itself (`to.here`) or to an address beyond the remote
(`from.host`) is the owner's, and a `403` says which forward named it.

What a token's list adds or changes says that token asked for it, in `by`; what it sends back
as it was keeps the `by` it had, and a `by` the token sends is never taken. When the token is
revoked, or changed so it no longer sees a remote of the forward or no longer has the right,
its forwards are disabled (`off`) at once, `by` kept, and the page says the token is revoked.
Turning one on again, on the page, keeps its `by`; changing it there makes it the owner's.

Beside them the answer says where each socket and port of serviceman's own comes from, for a
program that carries the same on to a remote: `"sources": [{"socket": "sockets/loki.sock",
"from": {"remote": "vps1", "port": 3100}}]`, one for every forward onto serviceman itself that
is not disabled, `{"port": …}` for one on its loopback, `from` as this file writes it. A token
gets those whose `from.remote` is a remote it sees: a token that carries `loki.sock` sees
`vps1` and the remote it carries it to. The sources are read and never written: `PUT` keeps
them as they are, whatever it is sent. One whose `from` has a `host` is listed too, and a token
may not carry it: its forward would reach an address beyond the remote, and is the owner's.

### Mounts

A folder of one remote, mounted on another, read-only or read-write: `from` is where the folder
is, `to` where it shows up. sshfs on `to` speaks SFTP straight to the agent of `from`, over the
tailnet (through serviceman when the two agents cannot reach each other), to the folder, which
shows it and nothing outside it. No ssh and no key.
**Mounts**, on Home, writes this list for you; [Mounts](mounts.md) says how it works.

```json
"mounts": [
    {"label": "photos", "from": {"remote": "laptop", "path": "~/Pictures"}, "to": {"remote": "vps1", "path": "/mnt/photos"}, "mode": "ro"},
    {"label": "serviceman's data", "from": {"here": true, "path": "."}, "to": {"remote": "vps1", "path": "/mnt/serviceman"}, "mode": "ro"}
]
```

| Field         | What it is                                                                         |
|---------------|------------------------------------------------------------------------------------|
| `label`       | Any text of one line, up to 100 characters, one per mount.                         |
| `from.remote` | The remote the folder is on.                                                       |
| `from.here`   | Or `true` in place of `from.remote`: the folder is serviceman's own, in its state dir. |
| `from.path`   | The folder: from `/` or `~/` on a remote, `~` the agent's user's home. On serviceman itself, a folder inside its state dir written from it, `.` for the whole of it, never through `..`. |
| `to.remote`   | The remote it is mounted on, with the agent's root half. Never serviceman itself.  |
| `to.path`     | Where: a full path one level below the top at least (`/mnt/photos`), never under the system's own folders (`/etc`, `/usr`, `/var/lib/serviceman`…). Two mounts on one remote never share a path, nor sit one inside the other. |
| `mode`        | `ro` (read-only, the default) or `rw` (read-write).                               |
| `off`         | `true` disables it: written down, and not mounted.                                 |

Both remotes run the agent, version 1.38 or newer; a folder of serviceman's own needs it only on
`to`. A program reads the list with `GET /api/v1/mounts`, `{"mounts": [...]}` as this file
writes them, and writes it back whole, changed, with `PUT /api/v1/mounts`. Both are the owner's
alone: no token's right reaches them.

### Logline

[Logline](../logline/) is where the remotes' logs go: one endpoint, and ClickHouse behind it.
serviceman says where it is, and asks it for the token each remote sends its lines with.

It is set on the **Logline** page: **Set up**, or **Change** once it is set, opens a page
of its own, `/logline/where`, for the address, the admin token and the viewer. The address is one
every remote reaches. They are written here, and the admin token goes to the Secrets library: it is
never written to this file, and not shown again. A token left empty on **Change** stays as it is.
**Disconnect…** on the same page takes `logline` out of this file: no remote sends a line until it is
back, and the lines written meanwhile are never sent. What Logline has stays.

```json
"logline": {"endpoint": "http://logline:3000/lines", "admin": "logline"}
```

| Field      | What it is                                                                                 |
|------------|--------------------------------------------------------------------------------------------|
| `endpoint` | Where the remotes POST their lines.                                                        |
| `admin`    | The name of a secret in the **Secrets** library holding Logline's `ADMIN_TOKEN`. The value is never in the config. |
| `ui`       | Where Logline's viewer is, such as `http://logline:8081/`. Optional: without it, **Open Logline ↗** and every link to Logline open the viewer the control page serves itself (below). |

**Logline's viewer on the control page.** serviceman serves Logline's own viewer, its three
files (`logline/log-ui`) as they are, at `/logline/viewer/` of the control page, behind its
sign-in: the owner's alone, as every route no right names. No token's right reaches it: the
viewer reads every remote's lines, and a token is of its remotes. Its page sends its queries to
`/logline/viewer/clickhouse` beside it, and serviceman sends each to ClickHouse on Logline's
remote (the remote of the service named `logline`) through the link its agent dialled, to
`127.0.0.1:8123` there, as the `log_ui` user Logline's own nginx asks with: no password,
`readonly`, `SELECT` on `default.otel_logs` and the size columns of `system.parts` and
`system.disks` alone, 30 seconds and 4 threads a query. As nginx does, the page's own headers
and cookies stay behind; the address goes on with the query's parameters (`param_<name>`) and
`default_format` and nothing else, so no user, password, role, session or setting is the page's
to pick (a 400 says which name was refused); a query is a POST of 1 MB at most. A query the page
lets go of, a range picked again, closes its way to ClickHouse, and ClickHouse stops it there.
Logline's remote not connected, or nothing listening on ClickHouse's port there, is said in
the viewer in words, where it says what ClickHouse refused. Its queries are reads, and none is
written to serviceman's log. Nothing on Logline's remote is published for this, and no wall
stands between serviceman and its lines.

Logline itself runs on one remote, as a compose project. serviceman carries its files in its
image and keeps that remote's copy the same: **Update** on Logline's page compares
every file by sha256, puts the ones that differ in the project's folder, runs
`docker compose up -d --build` there, and starts again each service that mounts a file that was
put (a file is replaced whole, and a container keeps the old one until it starts again). The
remote is the one the service named `logline` is on, and the folder is the one its containers
were started from; `.env` and what Logline keeps are the remote's and stay. Logline has to be
started there once by hand, the first time.

**Disk usage** on Logline's page says what its lines take, in all and day by day: a bar a day up to
today, a month of them at least, and the days in a table with their size, their lines and their size
uncompressed.
**Delete older than** 7, 14 or 30 days drops the days before that whole: Logline keeps
a day as one piece of its table, so a day goes at once and its space with it, and today never
goes. Picking a period turns the days it would delete red before anything goes, and the delete
is asked once more. serviceman asks Logline for both with the admin token, as for the tokens, so
nobody who only opens Logline's viewer can delete. A table that deletes lines by itself has its
**TTL** there. Lines with no date, under **No date**, are never deleted.

A remote with `"logs": "all"` is told the endpoint and a token of its own. Logline binds that
token to the remote's addresses, which the agent says when it dials in; the token works from
those addresses and nowhere else. serviceman keeps the tokens it was given in
`data/logline_tokens.json`, mode 600, and takes a token back when its remote leaves the config.

The moment a remote is switched on is its **floor**: every line from then on is kept, and none
from before. The agent writes the floor down before anything else, in
`<agent folder>/logline/settings.json`, so a restart does not move it. Switching `logs` on or off
is told over the link the remote is on; it does not dial in again. The remote's **Logs** tab
switches it, and says where its lines go, from when, how many went and how many wait, and why
the last telling failed if it did. Lines written while it is off are never sent.

A remote switched on follows every container it has — the ones there, the ones stopped, and
every one started later — from its floor, into a spool on its own disk, and sends the spool to
Logline in batches: what ten seconds gather, or a thousand lines, whichever comes first, so a
trickle is a batch every ten seconds and not an insert a line. A batch leaves the spool only
when Logline has it; while Logline cannot be reached the spool grows, up to a gigabyte or a tenth
of the disk, and then the remote stops reading and docker keeps the lines until there is room.
A batch Logline answers it will never take as it is (a 400, a 413, or a 422 for what its store
refuses about the lines themselves: a time the table cannot hold, more days than one insert
may span) is halved, and its half again, until a half is taken: a batch of too many days goes
in so, by halves, and what is left at the end is the one line Logline refuses. That line is put
aside in `<agent folder>/logline/spool/refused/`, a file with Logline's `answer` and the line as
`POST /lines` takes it, in `batch`, and every other line goes in. Nothing sends such a file
again, and nothing deletes it; the problems bar names the remote for as long as one is there,
its card with what Logline answered for the newest file, and counting from the oldest one.
The folder keeps a thousand files or 64 MB: past that the refused line waits in the spool with
every line behind it, as for a Logline that is away, until there is room. The card is a warning
while lines still go, and turns to a failure once a refused line waits there for room. Once what Logline
refused is mended, a file goes by hand, from the remote, to where and with the token its agent
was told in `logline/settings.json`:

    cd <agent folder>/logline
    jq -c .batch spool/refused/38-38.json | curl -sS --data-binary @- \
        -H "authorization: Bearer $(jq -r .token settings.json)" "$(jq -r .endpoint settings.json)"

A container labelled `logline=off` is left alone: Logline's own four carry it, so the remote
Logline runs on does not send Logline its own lines back. The agent's own lines go too — what it
connected to, what it was asked, what went
wrong — labelled `service=serviceman-agent`, from the moment collection starts, the lines it
wrote just before that included. What a program prints is not the agent's: it goes under its
service's name, with its stream, as it printed it, the way a container's lines do, so a
service's Logs tab finds it. How it is kept from losing or repeating a line is in
`notes/logline.md`.

Folders go besides the containers, on the same tab: **Add folder** opens a page that asks which
one, [picked from a list](remotes.md#a-folder-of-a-remote-picked-from-a-list) that says which of
its files are read, and what its lines are about, and a folder's row opens its own page, where it
is changed or read no more. It is a folder — every file in it — or a folder and a pattern,
`/var/log/nginx/*.log`, from `/` or `~/`. Files already there when a folder is added are read from
where they end then; files that appear later are read from their start, a line at a time as they
are written. A file is known by its inode, so logrotate's rename keeps it, and one truncated in
place is read again from its start. Compressed and hidden files, and folders inside it, are left alone. Each line is
labelled `host`, `service` — the name given, or the folder's own — and `file`. serviceman's own
log is one such folder: its `data/logs`, read by the agent on the serviceman host.

## A service on a remote

```json
{
    "name": "grafana",
    "type": "docker",
    "remotes": ["vps1", "vps2"],
    "publish": {"host": "grafana.example.com", "port": 3000},
    "image": "grafana/grafana:latest"
}
```

Every `docker` and `shell` service belongs to a remote: `remotes` lists the remotes it may run
on, best first, and one of them is required — a container and a program run where an agent is,
and nowhere else. `"remote": "vps1"` is shorthand for a list of one. An `external` service names
none: it already runs somewhere, on no remote of ours.

When an instance starts, serviceman **reserves** a remote: the first one on the list that is
online, written down before anything is started, and kept for the life of that copy. A remote
that fails to start it is crossed off and the next one is tried. Nothing moves by itself
afterwards — a running instance stays where it is until it stops.

The address stays here; the container runs there. serviceman drives docker over the link —
run, start, stop, inspect, logs — and every request rides back through the same link, so
the remote needs no open port. The visitor sees no difference.

While the agent is away the service is out of reach: what already runs over there keeps
running, and a request gets `shop: vps1 is offline`. When the
agent dials in again, a container still running is adopted, not started twice, and a service
with `"start": "always"` is started then.

A folder in `volumes` is a folder on the remote, and the agent makes it if it is
missing. Write it as an absolute path — a relative one is read against the config folder on
this host, which means nothing over there.

### Moving a service to another remote

**⋯**, **Move…** on a service's page takes it to another remote with its files.
The page first shows what goes, from where to where and how much it is, what of it does not go, and
what stands in the way: no room there, a port that is taken, a folder of that name that is somebody
else's. Nothing is touched meanwhile. **Move** then does, in this order, what you would do by hand:

1. The images it runs are fetched there, while it goes on running here.
2. It is stopped here, and nothing starts it until the move is over: a visitor waits.
3. Its files are copied, straight between the two remotes where they reach each other.
4. This file names the new remote: its `remote`, its folder, and each path in its entry that went
   along. The forwards that are part of it follow it. An app folder's `bin/configure` and
   `bin/build` run there.
5. It starts there, and has moved once it answers. One you had stopped stays stopped.

Its page ticks these off as steps, the one under way with its time, and shows how far the image and
the files are. Its addresses stay as they are, and answer again once it is up there.

Whatever fails on the way takes it back, and so does **Cancel**: this file says what it said
before, what was copied is deleted there, and the service is up again where it was; its page says
why. An image on its way is not stopped: it comes down to its end, and is there for the next try. A
remote that drops in the middle is waited for, and a restart of serviceman goes on with the move
from where it was.

| What it has                                                        | How it goes                              |
|--------------------------------------------------------------------|------------------------------------------|
| Its folder: a program's, or the one with the compose file          | File by file, each with its mode, as the agent's own user. |
| What containers write: a folder of its folder they mount, the storage kept for it, a docker volume | By `tar` as root, each file with its owner and its mode. |
| A folder or a file of the remote it was given                      | To the same place there. When something is there already, **Use existing** takes that one as it is, and copies nothing. |
| A database it picked                                               | It stays with its server. A program reaches it through a [forward](#forwards) made with the move; a container has no way to one, and does not move until it has a database there. |
| A docker volume nobody named                                       | It does not go: it belongs to its container, and is made anew with it. |

A file that cannot be read ends the move before anything of the service is changed, so none is
ever left behind unsaid. What the service had on the old remote stays there, and its page says what
that is and how much: **Delete…** deletes it, asked first, and no copy of it is kept; **Keep** leaves it
there and says no more. It is not deleted while anything needs it, another service that runs in that
folder or a mount that shows it. A service moved back finds what it left; what comes back is newer,
and takes its place: a folder's once the service answers, a docker volume's at once, for docker
cannot set one aside.

A service that runs on a list of remotes or on a `#tag` is not moved: that list is its settings.
Nor is one that already runs somewhere by itself, and a folder of files serviceman serves is on no
remote at all.

By hand, for one kept as a folder:

    docker compose stop                                           # on laptop, in its folder
    tar -C /srv/shop -cf - . | ssh vps1 'mkdir -p /srv/shop && tar -C /srv/shop -xpf -'
                                                                  # "remote": "vps1" in this file
    docker compose up -d                                          # on vps1, in its folder

`GET /api/v1/services/<name>/move?to=vps1` answers what the page shows, and does nothing;
`POST /api/v1/services/<name>/move` with `{"to": "vps1"}` begins it. Both take `folder` as well, its
folder there, and `use`, the paths of what is there already and is to be used as it is. `DELETE` of
the same address stops the move, or puts away the word of how it ended.
`POST …/move/left` with `{"machine": "laptop", "delete": true}` deletes what it left there, and with
`false` leaves it and says no more. How far it is stands in the status: `move.going` has its `steps`,
the `step` it is in and for how long, `step_ms`, and the service's `copy` the image or the files on
their way.

### A kind of remote instead of one remote

A service names the remotes it may run on, best first — and a `#tag` stands for every remote
carrying it:

```json
{"name": "grafana", "type": "docker", "remotes": ["#gpu"], "publish": {"host": "grafana.example.com", "port": 3000}, "image": "grafana/grafana:latest"}
{"name": "api", "type": "docker", "remotes": ["vps1", "#eu"], "publish": {"host": "api.example.com", "port": 8080}, "image": "demo/api"}
```

The second one prefers `vps1` and falls back to anything tagged `eu`.

Tags come from two places: this file, and the remote itself — `serviceman-agent --tag gpu`,
which holds while its link does. So a tag nothing carries yet is not an error at load; the boot
writes `serviceman_tag_nowhere` for it, and the service waits for a remote that answers.

### A remote that adds itself

One secret lets a remote nobody has written down join the fleet:

```json
"join": {"token": "0c0f…a91b", "tags_allowed": ["gpu", "eu"], "name_prefix": "auto-"}
```

```
serviceman-agent --url https://serviceman.example.com --token <the join token> --tag gpu
```

serviceman writes the new remote into this file — with a secret of its own, the tags it was
allowed to claim, and the `machine` it says it is — and it appears on the control page like any
other. It is named after its name on the tailnet, `name_prefix` before it (`auto-laptop`
for `laptop.tail1234.ts.net`), or after its hostname on a remote with no tailnet. That secret is handed to the remote as it joins, and its agent keeps it beside itself
(`token` in its folder) and dials with it from then on: the same remote coming back takes its
own entry again instead of leaving a dead one, and once it has dialled with its own token the
join token is refused for its name (`remote_refused` with `joined_before`), so whoever holds the
join token cannot come back as a remote that already joined. A host that no longer knows the
kept token (its `data/` gone, or another host altogether) refuses it as `unknown_token`, and the
agent dials next with the token it was started with: the join token joins it again, and the
token handed then takes the old one's place (`agent_token_unknown` in the agent's log).

**A tag in the config is a fact; a tag from a remote is a claim.** A remote may only claim
what `tags_allowed` lists; anything else is dropped and written to the log. The join token is
the trust boundary of the fleet — whoever holds it gets a remote in and the work that goes
with it — so it is a password, not a setting. Leave `join` out and no remote can add itself,
which is the default.

## A service

```json
{
    "name": "grafana",
    "title": "Grafana",
    "type": "docker",
    "remotes": ["vps1"],
    "publish": {"host": "grafana.example.com", "port": 3000},
    "image": "grafana/grafana:latest",
    "policy": {"start": "on_demand", "stop_after_idle": "30m", "start_timeout": "90s"}
}
```

| Field     | What it is                                                                       |
|-----------|----------------------------------------------------------------------------------|
| `name`    | Lowercase letters, digits, `-` and `_`. It names the container and the API path. |
| `title`   | The name on the control page and on the waiting page. Optional.                  |
| `type`    | `docker`, `shell`, `external` or `files`.                                        |
| `publish` | Everything outside: the address it answers on, and the port behind it.           |
| `remotes` | The remotes it may run on, best first. Required for `docker` and `shell`; none for the rest. |
| `redirect`| Wake it, then send the visitor to this address instead of proxying. Optional.    |
| `auth`    | The service to ask before anything of it answers, at every address it has: an authwall ([behind a wall at every address](#behind-a-wall-at-every-address)). Optional. |
| `policy`  | The fields below.                                                                |

Everything else in a service says how it is run: the image, the command, the address it
already answers on.

### Behind a wall at every address

`auth` puts a service behind a wall wherever a visitor comes from: its own address on
serviceman, every name a remote's door gives it, a websocket. The wall is another service,
[authwall](https://github.com/vbarbarosh/authwall) or anything that answers its door, and it is
asked as a door asks it ([a wall in front of a name](remotes.md#a-wall-in-front-of-a-name)):
before anything of the service is touched, even whether it is up; a no sends the visitor to
`/auth/sign-in` on the name they asked for, and `/auth/…` there is the wall's own.

```json
"services": [
    {"name": "authwall", "type": "external", "publish": {"host": "authwall.localhost"}, "upstream": "127.0.0.1:3200"},
    {"name": "notes", "type": "files", "publish": {"host": "notes.localhost"}, "auth": "authwall"}
]
```

A door's rule may name a wall too: a service with its own asks its own, once, in place of the
rule's. It is the **Auth** list in the **Addresses** card of the service's **Settings**: none, or
one of the walls there are; one behind a wall has a lock before the address on its card. A
domain is put behind a wall on its own page, under **Auth**, where a click on its row on
**Addresses** leads. The **Authwall** page is one table of the walls: each wall, what it is used by
(all apps, its services, its domains), the remotes it runs on, and how it stands.

### A wall per team

Each team may have a wall of its own, with its own users: the **Authwall** page lists the walls,
and **New authwall** makes one, a copy of `authwall` under a new name (`authwall-team-a`, its title
the team's): the team first, then the first of its users, or none. The last option of every
**Auth** list opens that form. A wall is a service called `authwall`, one whose name starts
with `authwall-`, or any service something stands behind.

The copy runs as `authwall` does: the same image, port, remotes and environment, who may sign
in among them. It is a wall of its own: its address is made of its name
(`authwall-team-a.localhost`, and a setting naming `authwall.localhost` names the new one), every
path it writes is kept under its own name, and it takes none of `AUTHWALL_SECRET`, `AUTHWALL_DB`
and `AUTHWALL_SEED`; the first user typed in the form is its seed. Only a wall serviceman runs as
a docker image can be copied. The same through the control door:

    POST /api/v1/walls
    {"from": "authwall", "name": "authwall-team-a", "title": "team A", "user": {"username": "ann", "password": "…", "email": "ann@example.com"}}

`user` may be `null`, for a wall with no user yet.

### publish

| Field          | What it is                                                                          |
|----------------|-------------------------------------------------------------------------------------|
| `host`         | One address. Use `hosts` for a list. `*.example.com` matches every name under it.   |
| `port`         | The port the service listens on **inside** the container, the stack or the program. |
| `strip_prefix` | The service behind a path prefix sees paths without it.                             |

Exact hostnames win over wildcards. An address belongs to one service only. A program that
answers nowhere has no `publish` at all.

## Addresses with a path

An address is a hostname with an optional path prefix:

```json
{"name": "pdf", "type": "docker", "remotes": ["vps1"], "publish": {"host": "tools.example.com/pdf", "port": 3000}, "image": "demo/pdf"}
{"name": "img", "type": "docker", "remotes": ["vps1"], "publish": {"host": "tools.example.com/img", "port": 3000}, "image": "demo/img"}
{"name": "www", "type": "external", "publish": {"host": "tools.example.com"}, "upstream": "127.0.0.1:7000"}
```

One hostname is shared by many services this way. The longest matching prefix wins:
`/pdf/report` goes to the pdf service, `/img/logo.png` to the img service, everything
else to the www service. `/pdf` claims `/pdf` and everything under `/pdf/` — never
`/pdfx`. Without a root service on the hostname, an unclaimed path answers 404.

The service sees the path as the browser sent it: the pdf service above receives
`/pdf/report`. Set `"strip_prefix": true` inside `publish` when the app expects to live at
the root — the same request then reaches it as `/report`.

## An address serviceman keeps for a service

Every service with an address also has one of serviceman's own:

    http://localhost:3000/redir/07c20748/auth/callback
      →  http://google-docs-writer.localhost:3000/auth/callback

Anything asked there is sent on to the service's own address, with the rest of the path and the
whole query untouched, and nothing is started to answer it. The control page shows it on the
service, ready to copy.

**It exists for the rules other people have about addresses.** Google will not take
`http://google-docs-writer.localhost:3000/auth/callback` as an OAuth redirect — over plain http
it accepts `localhost` and `127.0.0.1` and nothing else, and a name under `localhost` is not
`localhost`. It will take `http://localhost:3000/redir/<uid>/auth/callback`, which lands here
and finishes at the service's own name — where the browser has the app's session, which a proxy
would have lost.

The uid follows the service's name and does not change.

## Wake it, then hand the visitor over

```json
{
    "name": "google-docs-writer",
    "type": "shell",
    "remotes": ["laptop"],
    "publish": {"host": "google-docs-writer.localhost", "port": 8090},
    "cwd": "/home/user/google-docs-writer",
    "argv": ["node", "src/http.js"],
    "redirect": "http://localhost:8090"
}
```

`http://google-docs-writer.localhost:3000/` is then a door, not a proxy: serviceman starts the
program, waits until it answers, and sends the browser to `http://localhost:8090/` with a 302.
The path and the query come along, and the answer is never cached — the door has to be knocked
on every time, or a browser would go straight to a service nobody woke.

This is for an app whose session belongs to an address of its own: a cookie, or an OAuth
callback registered with somebody else, that only works on `localhost:8090`. The door gives it
a name; the app keeps its own origin.

**serviceman sees nothing after the handover.** The visitor talks to the service directly, so
there is no honest idle clock: `stop_after_idle` is off for a handover service unless it asks
for one itself, and then it counts from the last visitor through the door, not from the last
thing the app did.

Whoever sees the traffic can stop the service — and that is the app now. An app that exits by
itself after a quiet spell is marked stopped by serviceman (a clean exit is not restarted), and
the next visitor through the door starts it again.

Only a service that is started for a visitor can carry a `redirect`: `docker`, `shell`.

## type: shell

The agent runs the command on its remote and keeps it alive:

```json
{
    "name": "clickhouse-socket",
    "type": "shell",
    "remotes": ["server"],
    "command": "socat UNIX-LISTEN:/srv/clickhouse.sock,fork,unlink-early,mode=666 TCP:127.0.0.1:8081",
    "policy": {"start": "always", "restart": "always"}
}
```

| Field     | What it is                                                                   |
|-----------|------------------------------------------------------------------------------|
| `command` | The line, run through `/bin/sh -c`. Pipes and redirections work.             |
| `argv`    | The program and its arguments, when no shell is wanted. Wins over `command`. |
| `image`   | The environment its lines run in. Without one they run on the remote itself. |
| `volumes` | The paths it keeps inside its image ([Storage](#storage)). A service with any runs on one named remote. |
| `user`    | Who it is inside that image: `node:node`, `1000:1000`. Default: whoever runs the agent, by number. |
| `devices` | What of its remote that image's container is given: `"/dev/kvm"`, `"gpu"`, the video card, or both, `["/dev/kvm", "gpu"]`; or nothing ([A device of the remote](#a-device-of-the-remote)). |
| `gpu`     | `false`, and nothing else: no version of it is given the video card, whatever it asks for. Its page writes it when the card is taken off ([The video card](#the-video-card)). |
| `lifecycle` | A line for each moment of its life. See below.                             |
| `cwd`     | Where it runs. Left out, the agent's `services` folder — or one of its own there when it installs itself. |
| `env`     | Added to the environment serviceman itself has, after `PORT` (below). What is kept out of the config goes over it: [the variables of an app](#the-variables-of-an-app). |
| `github`  | The repository on GitHub an app folder takes its new versions from, `https://github.com/you/notes`, or a folder in it ([a new version from GitHub](#a-new-version-from-github)). Optional: its page writes it. |

### Its port on another remote

A program that listens on a port of its remote's loopback, a language model's server say, is
used from another remote: the laptop. **Port forwards**, a card of a new program and of a program's
**Settings**, says where it shows up,
and **Create** or **Save** writes the program and its forwards together. Each remote picked gets the port as a socket file,
`~/.sockets/<name>.sock` unless another is typed (an agent after 1.40.1 makes the folder,
`0700`; an older one wants it there), or as a port on its loopback; the program's own remote
may be picked too, for another port there. **This host**, where serviceman runs, needs no agent:
serviceman listens itself, on `sockets/<name>.sock` in its state dir (`data/sockets/llm.sock`) or
on a port of its loopback, `"to": {"here": true, "socket": "sockets/llm.sock"}`. Each is a
forward ([Forwards](#forwards)) with `service` naming the program:

```json
"services": [
    {"name": "llm", "type": "shell", "remote": "server", "cwd": "/home/user/llm", "command": "sg render -c './llama-server -m model.gguf --host 127.0.0.1 --port 8080'", "policy": {"start": "always", "restart": "always"}}
],
"forwards": [
    {"label": "llm → laptop", "service": "llm", "from": {"remote": "server", "port": 8080}, "to": {"remote": "laptop", "socket": "~/.sockets/llm.sock"}}
]
```

They stay with the program: a new name carries them, a move to another remote brings the port
from there, and **Remove…** takes them out with it (`DELETE /api/v1/services/<name>` answers
`"forwards_removed": [...]`, their labels). Its page says where its port is, with each forward's
state as Forwards shows it. A forward does not wake a program that sleeps: one with an address
starts with serviceman for its port to be there. Programs send the same as the page,
`{"service": {...}, "forwards": [...]}` to `POST /api/v1/services` or `PUT
/api/v1/services/<name>`: the list takes the place of the forwards that are part of it, and left
out leaves them as they are.

### The lifecycle of a program

```json
{
    "name": "google-docs-writer",
    "type": "shell",
    "remote": "laptop",
    "publish": {"host": "google-docs-writer.example.com", "port": 8090},
    "command": "bin/run",
    "lifecycle": {
        "install": "git clone https://github.com/vbarbarosh/google-docs-writer . && npm install && bin/configure",
        "update": "git pull && npm install",
        "stop": "bin/flush",
        "uninstall": "dropdb google_docs_writer"
    }
}
```

`command` is what the service **is** — the line that runs and keeps running. The lines in
`lifecycle` are the moments around it, each run in `cwd` through `/bin/sh -c`, on the remote
that carries the program:

| Line        | When it runs                                                                  |
|-------------|--------------------------------------------------------------------------------|
| `install`   | The folder is not there yet. Once — the folder is marked with the line that made it. It always runs in an empty folder. |
| `update`    | The folder is there and the install line has changed. Without it, `install` runs again. |
| `stop`      | Before the program is stopped, for any reason. `SERVICEMAN_REASON` says which. |
| `uninstall` | The service is gone from the config. It is stopped first, then this runs. For what the program made elsewhere — a database, a registration. Not for its folder. |

### Fetching a program again

The program moved on — a commit was pushed — and the config did not change, so serviceman has
no reason to notice. **Reinstall**, under **⋯** on its page (`POST /api/v1/services/<name>/update`), is how
you say so: it stops the service whatever it is doing, runs the `update` line, or the `install`
line in an empty folder when there is no `update` line (the page asks before it empties one), and
starts it again if it was running, starting or failed. Nothing starts it while the line runs: a
restart it was waiting for is called off, and a request that wakes it waits for the line to end.

Nothing else about the service moves. It keeps its name, its address, its folder — the name of
that folder is made from the service's name, not from a moment in time — and its storage, which
is a folder of its own beside it, never inside what an install empties. Which is to say: after
a `git clone` install line runs again, the working copy is new and `data/<service>/…` is
exactly what it was.

Whatever serviceman gave up on before is forgiven at that moment: a service that had used up
its start attempts gets them back, because this is a different program now.

### A new version of an app folder

An app folder (`bin/run` in a folder named in `cwd`, as **App folder** on the New service
form makes one), and a docker service [kept as a folder](#a-folder-of-its-own), take a new version the
two ways it was made: **Upload folder…** or **Upload zip…**, under **⋯** on its page, in place of
**Reinstall**. One whose code is on
GitHub takes it [from there](#a-new-version-from-github). **`data/` is the service's working space, never merged
or overwritten:** what the app keeps lives there, and it is all that outlives a new version:

1. the page reads the folder or the zip and sends its files beside the folder, to `<folder>.new`,
   as soon as it is picked: the browser's pick is the only ask. One that is no app (empty, with
   no `bin/run`, or no compose file for a docker service, holding links) is said on the page,
   and nothing is sent;
2. serviceman stops the app, whatever it is doing: running, starting, or failed and waiting to
   be started again;
3. it sets the folder aside as `<folder>.old` and puts `<folder>.new` in its place;
4. `data/` is moved over from the old folder, over any `data/` the new files brought; one that is a
   link, to a folder on another disk, goes as the link it is, also while that disk is away;
5. `bin/configure`, then `bin/build`, run in it, for those of the two it holds; not in a docker
   service's folder, which its compose file makes ready, and whose `bin/` is its own;
6. the new version starts, whatever the app was doing before;
7. once it is started, which for an app with a port means that it answers, `<folder>.old` goes. One
   that cannot be removed, a file of another user in it, is a line in serviceman's log
   (`service_replace_old_error`): the new version runs all the same. Until then the two versions
   stand side by side, with what the `bin/configure` of each made, and the disk needs room for both.

**A new version that does not work gives way to the version before.** When step 5 or 6 fails, a
`bin/build` that ends badly, a program that ends or never answers, serviceman undoes the steps: what
the new version started is stopped, `data/` goes back into the old folder, the new files go back to
`<folder>.new`, the old folder is the folder again, and the old version starts, whatever the app was
doing before. It is not set up again: what its `bin/configure` made is in its folder. In a docker
service's folder, what only the new compose file ran is taken away with `docker compose up --no-start
--remove-orphans`, and `docker compose up -d` brings the old one up. Whoever sent the new version is
told both, that the version before is back and why the new one failed, with the last lines it
printed. `data/` is one folder, so what a new version changed in it before it failed stays changed.

`data/` is the app's alone, and a new version's own `data/` never reaches it: a folder picked
from a working copy holds that computer's saves, keys (a `settings.json`) and `data/logs/`,
which have no place in the running app. The page does not send it at all: it stays on your
computer, and the bar says how many files it held. What the app ships (presets, templates,
assets) goes in a folder of its own beside `bin/`, which every new version replaces; an app
with no `data/` yet makes its own. Files put in `<folder>.new` some other way meet the same rule
at step 4: a `data/` among them is taken only by an app that has none, and otherwise left out,
which the answer and the log say as `data_dropped`.

Nothing starts the app from step 2 until step 6: a restart it was waiting for is called off,
a request that wakes it waits and gets the new version, or the one before when the new one cannot
be set up, and a second new version is refused until this one is in or the one before is back.
`bin/run` never meets a folder whose `bin/configure` has not finished.

The way back can fail too: the old folder will not move, its remote is gone, or the old version does
not start either, and the error says that as well. With the old folder still at `<folder>.old`, the
new version is not started: the app shows as failed, a request is answered with the reason, until
**Start** runs what is in the folder as it is.

A `<folder>.old` that is there when the next version comes, because serviceman was stopped in the
middle or could not remove it, is told by what it holds. With a `data/` in it, or with no folder in
its place, its swap was cut short, and it may be all there is of the app: the new version is refused
until somebody has looked. Any other is the version kept before, and goes.

`POST /api/v1/services/<name>/replace` is step 2 onwards, for whoever put the files there; it
answers once the new version has started, or with what failed. The files of a version that failed lie
at `<folder>.new`, with what its `bin/configure` made, so the same call tries them again, put right
there or as they are; the next version clears them.

**From a script, all of it in one call:** the zip as the body of a `PUT`, with the owner's token
or one with the `versions` right on the app's remote ([a token for every caller](deploy.md#a-token-for-every-caller)).
**Deploy script**, a card of the service's **Settings**, has this line, and **Create token** there makes a token kept to that
service alone, to be copied once with the line filled in (the page draws the token as dots):

    curl -T ai-lab.zip -H "Authorization: Bearer $TOKEN" https://serviceman.example.com/api/v1/services/ai-lab/zip

serviceman reads the zip as the page does (one top folder, or `bin/run` at the top; its `data/`
left out and counted), sends its files to `<folder>.new` and goes on from step 2. The zip is
written to a file in the temp dir as it comes and read from there a file at a time, so its size
costs disk, not memory: a zip of 400 MB takes some 50 MB while it goes. A zip64 (above 4 GiB, or
more than 65535 files) is read as any other. A sender that hangs up (Ctrl+C on `curl`) stops it while the
zip is checked or sent to the remote: the app stays as it was, and the next zip goes at once.
From the swap on it goes to the end, the new version running or the one before back. It answers
when the new version runs: `200` with the service as the page shows it, `data_files` how many
files of the zip's own `data/` stayed out, `files` and `bytes` what went. What fails is said with
its status: `400` for a zip that is no app, broken, or not a zip at all, `403` for a token that
does not see the remote or is kept to other apps, `409` when the app is busy (another zip on its way
included: one goes at a time) or a `<folder>.old` left from before stands in the way,
`413` for a zip above 64 GiB, `507` when serviceman's disk has no room for it, and `502` when the
new version failed.

A version that was put in place and failed is answered with more than the words, by this call and by
`/replace`:

    {
        "error": "Update failed, old version restored: bin/build failed: no space left on device",
        "kept": "old",
        "step": "build",
        "said": ["bundling 214 files", "no space left on device"]
    }

`kept` is `old` when the version before is back and started, `null` when that failed too: `error`
says how far it came. `step` is what failed, `configure`, `build` or `start`, an install line that
runs both being `configure`, or `send` where the files could not be put in the folder's place. `said`
is the last lines, 40 at most, of what that step or the program printed, in the order it printed
them. What is refused before the app is stopped has `error` alone: nothing was replaced.

An app folder's `data/` is its working space and its storage, with nothing to set: **Storage** lists it beside
what other services keep, and nothing but a person removes it. What the app writes to
`data/logs/` goes to Logline wherever its remote sends its lines there: the agent reads every
file in that folder, from the first line once the app makes it, and the lines carry the app's
name as `service`, so the **Logs** tab of the app's page shows them with the rest of its
lines. The app's **Storage** card says where they go, or why they stay on the remote.

A service's **Logs** tab shows the lines of the remotes its config names and no other's:
`service` is a label a remote writes as it likes, and `remote` the one Logline writes from the
remote's token, so a remote cannot put its lines under a service it does not run. A service
run here, with no remote named, is shown by its name alone.

Each is a row there, under the day it is of, the newest at the foot: its
time, and its words as they were written. A line that came on stderr is pink; one that says
"error" has a red edge on its left, one that says "warn" or "warning" an amber one, as does one
whose severity says so; the foot of the list shows the three. Above them, a find box (any case),
**Live** (new lines every 3 seconds while the page is in front; a click stops them), how many lines
the last 24 hours hold, and **Logline ↗** for the whole viewer. It shows the last 500; the count says
when there are more.

Read further up, the list stands still and says **Paused**: its foot, or a click on that word,
has the new lines come in again. At its top, **Older ↗** opens the viewer on the
line the list begins with, the find and the labels with it, to read on from there; where the last
24 hours have no line to show, it stands in the place of **Logline ↗**.

A click on a line opens it beside the list, as Logline's viewer opens one, and the rows are one
line each while it is open; on a phone it opens under the list. It shows the line's time to the
day; its severity, subject, group and parent, read from its words in the rules' form
(`[<group>][<subject>] … parent=<group>`) when it was not sent with them; its labels, a click on
one keeping only the lines that have it; **Context**, every line of the 2 minutes either side
of it, the find and the labels let go and the list paused until its chip over the list is closed,
which gives them back; and its words, with **Copy**.

serviceman reads them itself, from ClickHouse on Logline's remote, the way the viewer it serves
reads them ([Logline](#logline)): through that remote's agent, as Logline's read-only user. The
find, the labels and a line's time for Context go as parameters, never into the query.
Logline's remote not connected, or ClickHouse not answering there, is said in the tab over the
last lines it gave. A wall in front of a viewer `ui` names is no matter: the tab does not ask
it. With Logline not set, the tab has **Set up**.

### A new version from GitHub

An app folder, and a docker service [kept as a folder](#a-folder-of-its-own), can take their new
versions from a repository on GitHub, private or public. **Connect GitHub…**, under **⋯** on
its page, opens the card **GitHub** of its **Settings**, which asks the repository's address, as the
browser shows it, and a token where the repository is private. **Save** asks GitHub with both before
they are kept, and the app goes on as it runs. An app that is not here yet is made from its folder or
its zip first.

From then on its page says when something newer is there:

> **2 commits behind**
>
> Latest: Time per round
>
> Committed: 13:23

**Update** beside it, or on its card in **Services**, takes the last commit. serviceman fetches the zip
GitHub makes of it, and it goes in as any zip does, by the steps
[above](#a-new-version-of-an-app-folder): `data/` stays, `bin/configure` and `bin/build` run, and a
version that does not work gives way to the one before. Why it failed is on the page, with the last
lines it printed, until another version runs or a newer commit is there. **Nothing comes in by
itself:** what is pushed waits for the press, a commit that breaks something too.

- **A folder of the repository** is taken alone by its address,
  `https://github.com/you/tools/tree/main/apps/lab`, from that branch. What changes elsewhere in the
  repository is nothing newer for the app.
- **Which commit runs** is read from the zip a version came in: GitHub writes it there, and so does
  `git archive --format=zip HEAD`. A folder, or a zip made otherwise, says none; the page then offers
  the last commit there, under **Deployed commit unknown**. It is kept in `data/commits.json`.
- **Ahead of GitHub** is one whose commits are not pushed yet, and **Deployed commit not on GitHub** one
  GitHub does not know: **Update** takes the last commit there in their place. **Update drops local
  commits** warns of the same where each side has commits the other has not.
- **data/ kept, repository data/ skipped**, once it is in, says that the repository has a `data/` of its
  own: none of it goes into the app's.
- **GitHub is asked** each minute while the page is open, **Logs** and **Shell** aside, and each fifth
  minute without a token: it answers 60 questions an hour then. **Check**, on the card
  **GitHub**, asks at once.

**The token** needs to read that one repository and nothing else. The link under its field opens
GitHub's form for a new one, filled in but for the repository: pick **Only select repositories** and
yours there, press **Generate token**, and paste it. serviceman keeps it in the library of
[Secrets](#secrets), `github-you.notes`, for every app taken from that repository, and sends it to
GitHub's API and nowhere else: no app, remote, page or line of the log is given it. It ends after a
year unless you pick another day there; the page then asks for a new one, and the app runs on. For a
repository you are only a collaborator of, GitHub has the classic token alone, with the scope `repo`,
and that one opens every repository you can.

By hand it is two lines:

    curl -L -H "Authorization: Bearer $GITHUB_TOKEN" -o notes.zip https://api.github.com/repos/you/notes/zipball/main
    curl -T notes.zip -H "Authorization: Bearer $TOKEN" https://serviceman.example.com/api/v1/services/notes/zip

Through the control door it is the owner's alone; no right of a token opens it:

| Call                                   | What it does                                                  |
|----------------------------------------|---------------------------------------------------------------|
| `PUT /api/v1/services/notes/github`    | **Connect**: `{"address": "https://github.com/you/notes", "token": "github_pat_…"}`. Without `token` it is the one kept, or none. |
| `GET /api/v1/services/notes/github`    | How it stands now, below.                                     |
| `PUT /api/v1/apps/notes/github`        | **Update**: `{"address": "https://github.com/you/notes"}`, the address it has. It answers as a zip does, once the new version runs; `taken` is `false` where the last commit ran already, and nothing was stopped for it. |
| `DELETE /api/v1/services/notes/github` | **Disconnect**: the app runs on, and the token stays in Secrets. |

    {
        "address": "https://github.com/you/notes",
        "repository": "you/notes",
        "has_token": true,
        "running": "0f3c…",
        "last": {"commit": "9b71…", "title": "Time per round", "at": "2030-01-02T11:23:00Z", "address": "https://github.com/you/notes/commit/9b71…", "folder": ""},
        "state": "newer",
        "newer": 2,
        "trouble": null,
        "failed": null
    }

`state` is `same`, `newer`, `older` (what runs has commits that the last one there has not), `apart`
(both have some of their own), `absent` (GitHub does not have the commit that runs) or `unknown`.
`trouble` is why GitHub did not say, `{"said", "token"}`, `token` whether another one would help, and
`failed` how it went when that last commit was taken and did not come to run.

### An app put on a remote in one call

A small web app goes up on a remote, and later gets its new versions, by one line: the zip of an
app folder as the body of a `PUT`, with the owner's token or one with the `app_folders` right
([a token for every caller](deploy.md#a-token-for-every-caller)):

    curl -T notes.zip -H "Authorization: Bearer $TOKEN" "https://serviceman.example.com/api/v1/apps/notes/folder?remote=laptop&image=node:26-alpine&title=My%20notes"

The zip is an app folder, at its top or as its one folder. `bin/run` serves the app over http on
the port it finds in `PORT`, on every address of its container (`0.0.0.0`), since a program that
listens on `127.0.0.1` there is reached by nobody outside it. `bin/configure`, then `bin/build`, run
before it where the folder has them. Its own `data/` is left out and counted, as in
[a new version](#a-new-version-of-an-app-folder).

| In the address | What it is                                                                          |
|----------------|--------------------------------------------------------------------------------------|
| `<name>`       | The app's name, and its address: `notes` is `notes.localhost`, and `notes.apps.example.com` under an apps domain, as [an app sent to serviceman](#an-app-sent-to-serviceman) gets them. Lowercase letters, digits, `-` and `_`. |
| `remote`       | The remote it runs on: online, with docker. A new version may leave it out; one that names another remote is refused. |
| `image`        | The docker image its three lines run in, `node:26-alpine`.                          |
| `devices`      | What of its remote `bin/run` is given: `/dev/kvm`, for an emulator, and `gpu`, the video card, for what computes on one ([A device of the remote](#a-device-of-the-remote)). Both go with a comma, `/dev/kvm,gpu`; any other device is refused. Left out, nothing. |
| `title`        | What its card says over the name; left out, nothing.                                |
| `start`        | `on_demand`, unless said: the first visit starts it and a quiet spell stops it. `always` keeps it up. |
| `beside`       | An app that is there already, `mail`: the new one goes last on every [board](#app-boards) that has it. Left out, or with no board that has it, the new one is on none, and that is no error. |
| `env_of`       | Another app on a remote, `mail`: the variables it has and this one lacks are copied from it ([The variables another app has](#the-variables-another-app-has)). Read for a new version too. Left out, none. |

`image`, `title`, `start`, the `/dev/kvm` of `devices` and `beside` are read for a new app alone. From
then on the first four are the app's settings, changed on its page, and its boards are changed on
**Boards**: a new version leaves them as they are, whatever it says of them, and an app taken off a
board stays off.

**The video card comes with any version that names it:** an app that has none is given one before that
version starts, and a version that says nothing of `gpu` takes none away. Taken off on the app's page,
it stays off, whatever is sent later ([The video card](#the-video-card)).

**A URL or a token the app needs goes along in a header,** `X-App-Env`: the base64 of a JSON object of
names and values. Never in the address, which every log on its way keeps:

    curl -T notes.zip -H "Authorization: Bearer $TOKEN" -H "X-App-Env: $(printf '{"APP_URL":"https://tracker.example.com"}' | base64 -w0)" "https://serviceman.example.com/api/v1/apps/notes/folder?remote=laptop&image=node:26-alpine"

They are variables of its environment from its first start on, there before `bin/configure` runs. A new
version sent without the header leaves them as they are ([The variables of an
app](#the-variables-of-an-app)). What an app that is there was given already need not be said again:
`env_of` names that app.

**A name serviceman has not seen** becomes an app folder on that remote, in the agent's `services`
folder. Its files are sent, `bin/configure` and `bin/build` run, and only then is it written into
the config, the entry the New service form writes for an app folder with an image, and started.
Every line of it runs in a container of the image, which sees the app's folder as `/app` and nothing
else of the remote, but for `/dev/kvm` and the video card where the call asked for them; the app is
started by the same `docker run` line as every program in an image
([An image as the environment](#an-image-as-the-environment)). **A name that is there** takes the zip
as its new version, `data/` kept. The answer comes once the app answers, `201` for a new one and `200`
for a new version:

```
{
    "name": "notes",
    "made": true,
    "remote": "laptop",
    "image": "node:26-alpine",
    "devices": [],
    "address": "http://notes.localhost:8080/",
    "tailnet": "https://serviceman.tail1234.ts.net:3402/",
    "public": "notes.apps.example.com",
    "boards": ["apps"],
    "env": ["APP_URL"],
    "files": 12,
    "bytes": 48213,
    "data_files": null,
    "service": {}
}
```

`made` is whether it is new; `devices` is what of its remote it asks for, `["/dev/kvm"]` or `[]`, with
`"gpu"` in it on a remote that has no video card too;
`address` opens it on the computer serviceman runs on, `tailnet` on every device of the tailnet
(`null` off it), and `public` is its name outside (`null` with no apps domain). `boards` is the names
of the [boards](#app-boards) it is on, `[]` for none, and `env` the names of its variables, never a
value. `files` and `bytes` are what went to the remote, `data_files` how many files of the zip's own
`data/` stayed out (`null` for none), and `service` is the app as the page shows it. Two more are there
only when there is something to say: `env_left`, for a call with `env_of`, the names
[it did not copy](#the-variables-another-app-has), and `"back": true` for a new app that took
[the folder it had before](#an-app-removed-and-put-back).

**What fails says where, and what was printed there:**

```
{
    "error": "notes: exited with code 3 before a response",
    "step": "start",
    "said": ["reading the settings", "settings.json is missing"]
}
```

| `step`      | What was going on                                                                       |
|-------------|------------------------------------------------------------------------------------------|
| `check`     | The call or the zip was looked at. What is wrong with the call is said before the zip is read. |
| `send`      | Its files were on their way to the remote.                                              |
| `configure` | `bin/configure` ran.                                                                    |
| `build`     | `bin/build` ran.                                                                        |
| `start`     | `bin/run` was started, and its answer waited for.                                       |

`said` is the last 40 lines printed there; of a `check` or a `send`, none. A new version that failed
once it was in place says what [its own call](#a-new-version-of-an-app-folder) says of one. The status
is `400` for a call or a zip to mend, `403` for a remote or an app that is not the token's, `409` for
a name taken by something else, an app that runs on its remote itself, in no image (its new version
goes to `/api/v1/services/<name>/zip`), a remote offline, with no docker, or that has no `/dev/kvm`
to give or keeps it closed, or an app that is taking another zip (one goes at a time), `413` and
`507` for a zip too big, and `502` for what failed on the remote. What its variables are refused
for is with them, [below](#the-variables-of-an-app). A token turned away at the door, with no such
right or asking for an app it did not make, gets a `403` too, with `error` alone.

A new app that fails leaves nothing: no entry in the config or on a board, no container and no
folder, so the name is free for the next try. With its remote gone in the middle, what could not be
taken away is named in the error. A sender that hangs up before the app is started leaves nothing
either; a step on its way there runs to its end first, and from its start on the app goes up with
nobody waiting. One that took back the folder it had before leaves that as it found it.

**The apps, and what is done with them,** with the same token:

| Call                                  | What it does                                                    |
|---------------------------------------|------------------------------------------------------------------|
| `GET /api/v1/apps`                    | The apps, each `{name, kind, address, public, boards}`, `boards` the names of the [boards](#app-boards) it is on; one on a remote has the kind `folder`, and `remote`, `phase` (how it stands: `running`, `stopped`, `failed` and what is between), `image`, `tailnet` and `env`, the names of its variables, beside them. With `apps_read` alone `image` and `env` are left out. Beside `apps`, `"env_of": true` says that this serviceman copies [the variables another app has](#the-variables-another-app-has). |
| `PUT /api/v1/apps/<name>/env`         | Sets [its variables](#the-variables-of-an-app) with no new version of it. |
| `POST /api/v1/services/<name>/stop`   | Stops it: `202`, and `phase` says when it is done. A visit starts it again. |
| `POST /api/v1/services/<name>/start`  | Starts it: `202`, the same way.                                 |
| `PATCH /api/v1/apps/<name>`           | Gives it [another name or title](#another-name-for-an-app).      |
| `DELETE /api/v1/apps/<name>`          | Stops it and takes it out of serviceman, with its address.       |

Removed, an app leaves its folder on its remote, `data/` in it, and its container there, stopped:
nothing but a person deletes what an app kept. serviceman forgets its variables; the stopped container
has those it was started with until it goes too, `docker rm serviceman-<name>`.

### An app removed and put back

The token that made an app may put it back where it was, whoever removed it: a new app of the same name
on the same remote, by the same call, takes the folder that one left. The zip's files go in the place
of the old ones and `data/` stays, as for [a new version](#a-new-version-of-an-app-folder); then it is
configured, built and started as any new app. The answer has `"made": true` and `"back": true`. Its
variables, its settings and its boards are those of a new app: the call gives them again, or names
[an app that has the same variables](#the-variables-another-app-has) in `env_of`.

One that fails leaves the folder as it was: the old files, and `data/`, with what the new one changed in
it before it failed. The next try finds it there.

Whose folder it is is kept with the token, in `data/control_tokens.json`, until it is taken back, is
seen to be gone or empty, or is another service's. A token revoked takes that along. **Any other folder
that holds files is refused** with a `409` that names it: one that another token's app left or nobody's,
and every one of them to the owner's own call. Take it away first, or give the app another name.

### Another name for an app

An app put on a remote by that call gets another name, another title, or both, by one more:

    curl -X PATCH -H "Authorization: Bearer $TOKEN" -d '{"name": "pad", "title": "My pad"}' https://serviceman.example.com/api/v1/apps/notes

It answers `200` with what the app's own call says of where it is, all of it under the new name:
`name`, `remote`, `image`, `devices`, `address`, `tailnet`, `public`, `boards`, `env` and `service`.
One that runs is stopped for it and runs again, answering, by then; one that sleeps, or was stopped,
stays so. Who comes to its old address meanwhile waits, and gets the app.

**All it has goes along:** its folder on the remote, `services/notes` is `services/pad` there, `data/`
in it; what it keeps beside that, its variables and its secrets; its settings, its place on the boards,
the addresses made of its name, the door rules and the forwards that name it, and its place among the
apps of the token that made it. A line of the config that names a folder of the app, a file browser's
say, names the new one. A folder that is not the app's own one in `services` stays where it is. The
next version goes to `/api/v1/apps/pad/folder`, and `notes` is free at once, on that remote too.

A `title` alone restarts nothing, and `""` takes the title away. A name and a title it has already
change nothing.

**What is refused** changes nothing, and says the step `check`:

| Status | What for                                                                                       |
|--------|------------------------------------------------------------------------------------------------|
| `400`  | Neither a `name` nor a `title`, or one that is no text. A name an app may not have.           |
| `403`  | A token: an app it did not make, one that runs on its remote itself, or on a remote it does not see. |
| `404`  | No app of that name.                                                                           |
| `409`  | The new name is another service's, or something of an app that was there has it on the remote: a folder with files in it, a container. The app runs in no image: it is renamed on its page. It is being made, takes a zip or variables, moves, or is being renamed already: both names take no other call until that is over. Its remote is offline, which a `title` alone does not mind. Something is mounted in its folder. |

**A rename that fails on its way is taken back:** the app has its old name again, with all it had, and
runs under it if it ran. The answer is a `502`, as the app's own call says what failed: `error`,
`said`, the last 40 lines the app printed, and `step`, which is `stop` while it was being stopped,
`rename` while its folder and its config were given the new name, and `start` for an app that did not
answer under it:

```
{
    "error": "notes did not start under the name pad, and runs under its old one again: its program ended (code 3) before anything answered",
    "step": "start",
    "said": ["no licence for pad"]
}
```

With its remote gone in the middle there may be no way back: the error says which name it has. A caller
that hangs up stops nothing: the rename goes on to its end.

### The variables of an app

What an app needs and only a person has, the address of their tracker or a token for it, is kept out
of the config, which is a file to read and to copy. Its program finds it in its environment,
`process.env.APP_URL`, and `bin/configure` and `bin/build` do too. It comes with the app's zip, [in a
header](#an-app-put-on-a-remote-in-one-call), or with no new version of the app:

    curl -X PUT -H "Authorization: Bearer $TOKEN" -d '{"APP_URL": "https://tracker.example.com", "APP_TOKEN": "a-token-of-the-tracker", "APP_OLD": null}' https://serviceman.example.com/api/v1/apps/notes/env

    {"env": ["APP_TOKEN", "APP_URL"]}

Each goes over the one the app has under that name, `null` takes one away, and the rest stay. The
answer is the names it has then. An app that runs is restarted with them, and the answer waits until
the app answers; one that sleeps has them at its next start. A name its `env` in the config has too
goes from there: the value kept is the only one.

**An app that does not start with them gets the ones before back,** and is started with those. The
answer is a `502` with what the app printed:

```
{
    "error": "Start failed with the new env, old env restored: exited with code 4 before a response",
    "step": "start",
    "said": ["cannot reach *** as ***"],
    "kept": "old"
}
```

`kept` is `null` where it does not run with the ones before either. A new version that fails gives way
to [the version before](#a-new-version-of-an-app-folder), and that one has the variables it had.

**What is refused** changes nothing, and says the step `check`:

| Status | What for                                                                                       |
|--------|------------------------------------------------------------------------------------------------|
| `400`  | No JSON object of names and texts. A name that is not letters, digits and `_`, or begins with a digit. `HOME`, `PATH`, `PORT` and `SERVICEMAN_SECRETS`, which serviceman or the image sets. A name a database or a folder picked on its **Data** tab fills. A value with a line break: docker reads them a line each. |
| `403`  | A token: an app it did not make, or one that runs on its remote itself. The owner may set those of any program. The app named in `env_of` or `of` is another's, or on a remote the token does not see. |
| `404`  | No app of that name, or of the one named in `env_of` or `of`.                                  |
| `409`  | Its remote is offline, or has an agent from before these variables: the remote's page says how it updates. The app is taking a zip or other variables, is moving to another remote, or is being fetched again. The app named in `env_of` or `of` is no app folder run in an image, or is being renamed. |
| `413`  | All the variables of the app together are above 8192 bytes, written as JSON. A proxy on the way may take a shorter header than that: `/env` has them in the body. |

**No value is ever said back:** not in an answer, an error, a line of serviceman's log or [what a token
did](deploy.md#what-each-token-did). In the app's **Settings**, under **Env**, they stand by name: a new
value is typed over the one kept, which is not shown. What the app prints is its own. In the lines
serviceman shows of it, a value of four characters or more is `***` where it stands as it was given;
`docker logs`, and Logline where that remote sends its logs, have it as it was printed.

serviceman keeps them in `data/secrets.json`, mode 600, beside [the secrets](#secrets). The agent hands
them to docker as a person would, `docker run --env-file <file>`: a file with a line `NAME=value` for
each, mode 600, in the agent's folder for as long as that command runs. From then on the container has
them as docker keeps any variable, and `docker inspect` shows them to who may run docker there.

### The variables another app has

An app on one more remote, or a second one that reads the same tracker, needs what the first was
given. `env_of` in the address of [the app's own call](#an-app-put-on-a-remote-in-one-call) names the
first, and so does `of` in the call for [its variables](#the-variables-of-an-app):

    curl -T notes.zip -H "Authorization: Bearer $TOKEN" "https://serviceman.example.com/api/v1/apps/notes-2/folder?remote=vps1&image=node:26-alpine&env_of=notes"
    curl -X PUT -H "Authorization: Bearer $TOKEN" -d '{}' "https://serviceman.example.com/api/v1/apps/notes-2/env?of=notes"

What `notes` has and `notes-2` lacks is copied, name by name, inside serviceman: no value leaves it, and
`bin/configure` finds them there. What comes in `X-App-Env`, or in the body, goes over a copy, `null`
there keeps one from being made, and what `notes-2` has stays as it is. They are copies: a new value
given to one of the two later is not the other's. An app that has them all is not restarted for it.

They are the variables `notes` runs with, those of its `env` in the config too. Some are its own and stay
with it, and `env_left` in the answer names them, `[]` for none: what a database or a folder picked on its
**Data** tab fills, what serviceman or the image sets (`PATH`, `PORT`), and a value of the config with a
line break in it. Its [secrets](#secrets) are no variables: they are neither copied nor named.

Whoever may send a new version of `notes` may copy from it, and nobody else: a version would read them
anyway. An app that fails with the copies is answered as one that fails with any others, and they are
taken from it again.

### When a service ran

**Uptime**, on a service's **Overview**, is a row a day, today last, midnight to midnight in
the time zone of the browser that shows it, and at the end of each how long the service ran that
day. Its head sums the week up: `ran 21h 40m · 34 starts, 2.1s each`, half of the starts taking
less. What a row has:

- a thick band while it ran, a line while it slept, a tick above them for a start, two pixels wide
  however short it took;
- a red block for a failure, until the next start; tries one after another are one block;
- a hollow band while it was stopped, by hand or for good, and a red hollow one while its remote
  was away;
- a hatched one while serviceman itself was off, or its computer slept, and, paler, before its log
  begins: what the service did then is not known.

Point at one, tap it, or walk them with the arrow keys on a row that has the focus, and a box says
from when to when it was, for how long, and why:

    10:02 – 10:24 · ran 22m · slept: idle for 10m
    14:00 – 19:00 · 7 starts failed, down 5h · exited: code 3

All of it is read from serviceman's own log ([The log](logs.md#services)), and nothing is kept for
it: `grep 'service=crm ' data/logs/20261229.log` shows the same lines. With several copies the
service runs while one of them does. A renamed service has its days from before; one made anew under
the name of a removed one does not have that one's. With `SERVICEMAN_LOG_DIR=none` there is no such
file, and the card says so.

`GET /api/v1/services/<name>/uptime?since=<ms>` gives the same, up to eight days back, with the
owner's token: `spans`, each with its `since` and `until` in ms, its `state` (`running`, `starting`,
`asleep`, `stopped`, `failed`, `away`, `off` or `unknown`) and its `why`.

### The visits to a service

A folder of files prints nothing, and what an app already running writes stays where it runs. Their
**Logs** tab has the visits to them, read from serviceman's own log ([The log](logs.md#visitors)):
the same tab, with nothing asked of Logline and no need of it. A visit is one line, said once its
answer is over:

    404 GET /old.png 0.002s 192.0.2.7 from /maps.html
    502 GET /items 0.001s 192.0.2.7 · connect ECONNREFUSED 127.0.0.1:8081

That is the answer, what was asked for, how long it took, who asked and the page they came from,
then why nothing answered. What else the log says of the service by its name is there too: a new
version put in, **Health** finding it silent. A line has a red edge for an answer that failed
(5xx) and an amber one for what was not found or was refused (4xx). Its labels are the status, the
method, the host and the visitor's address. A visitor turned away by a wall never reached the
service: that visit is on the wall's own **Logs** tab.

`grep holiday-map data/logs/20261229.log` shows as much by hand. With `SERVICEMAN_LOG_DIR=none`
there is no such file, and the tab says so.

An app already running has its own lines there instead, as a program has, once its remote sends
its logs and reads the folder the app writes them to, under the app's name: **Add folder** on
the remote's **Logs** tab.

### Storage

A restart takes nothing away: a program writes into a folder of its remote, and what it wrote is
there at its next start. **Folder**, under **Runtime** in its Settings, says which folder that is.
The folder serviceman made for an install line is emptied when that line runs again, and deleted
with the service ([An image as the environment](#an-image-as-the-environment) says so in full).

A program in an image has its folder too, as `/app`. What it writes anywhere else is in its
container, and goes when that is made again: when what it runs or keeps changes, and for a newer
image. So it names the paths it keeps:

```json
"volumes": [":/app/data"]
```

**That is the whole of it — a path, and nothing to name.** serviceman keeps it as a folder in
the agent's own directory on the remote that runs the service:

    ~/serviceman-agent/data/<service>/app-data   →   /app/data

So everything the agent made is in one place and goes when the agent does, and `bin/uninstall`
plus one `rm -rf` still leaves the remote as it was found. A program that names no image has
nothing to keep a path in: named there, it does nothing, and the card says so. A service given a
new name takes its storage along.

A source before the path is still read, for the cases that need one: a name is a docker volume
that other services may share (`"shared:/mnt/things"`), and something with a `/` is a path on
that remote (`"/srv/x:/data:ro"`).

**A service that keeps something names one remote, and only one.** What it keeps is on the
remote that holds it and goes nowhere: a list of remotes to fall back on would mean the same
service coming up with somebody else's data, or with none, and a `#tag` would mean any remote
at all. serviceman refuses both at config time rather than finding out later.

The **Storage** row on the control page lists everything kept, the remote each thing is on,
and which services keep what in it.

### Secrets

A program that needs a key, a token or a client secret asks for it by name:

    secrets credentials

serviceman keeps those values in `data/secrets.json` — mode 600, beside what it writes about
itself, **never in the config** — and they are made on the control page, not in a file.

**The secrets of a service that is gone stay** under its name, for the day it is added again, until
you take them away on the **Secrets** page. A token comes by none of them: while they are there, its
[new app](#an-app-put-on-a-remote-in-one-call) of that name is refused with a `409`.

**A secret made on a service's page is that service's own.** Nothing else can read it, and it
cannot be reused elsewhere: two services may both hold a `token`, and they are not the same
token. The **Secrets** page, on **Home**, holds a *library* beside them — values written down once,
to be copied into as many services as need them. Copying happens on the host: a value that is
kept here never goes out to a page and back. The token that reads [a repository on
GitHub](#a-new-version-from-github) is in the library too, `github-you.notes`, given to no service.

The variables a call gave an app are kept in the same file, as little shown as the secrets. Its
program has them in its environment, with nothing to ask for: [The variables of an
app](#the-variables-of-an-app).

At start, the secrets of a service are put on the remote that runs it — `600`, in the agent's
folder — with a `secrets` command beside them: on the program's PATH when it runs on the
remote, mounted at `/usr/local/bin/secrets` when it runs in a container. A service with no
secrets gets no file and no command at all: its first secret, and the last one taken away, make its
container anew at the next start, and with the last one its file goes from the remote. One saved
while the service sleeps is there at the next visit, a visit at its remote's own
[door](remotes.md#a-remote-that-takes-the-traffic) too.

### An image as the environment

```json
{
    "name": "google-docs-writer",
    "type": "shell",
    "remote": "laptop",
    "image": "node:26-alpine",
    "publish": {"host": "google-docs-writer.example.com", "port": 8090},
    "command": "bin/run",
    "lifecycle": {"install": "npm install"}
}
```

With an `image`, every line runs **inside a container of that image**, with the program's folder
mounted at `/app` and `/app` as the working folder. The install line becomes

    docker run --rm --volume <folder>:/app --workdir /app node:26-alpine /bin/sh -c "npm install"

and the program itself becomes a container of serviceman's own, published like any other:

    docker run -d --name serviceman-google-docs-writer --label serviceman.service=… \
        --volume <folder>:/app --workdir /app --publish 127.0.0.1::8090 \
        node:26-alpine /bin/sh -c "bin/run"

**Nothing of ours runs in a container as root.** The default is the user running serviceman or
the agent, by number — `--user 1000:1000` — because a container that writes into a mounted
folder as root leaves a folder its owner cannot empty, cannot reinstall into and cannot take
away. `"user": "node:node"` names one the image has instead, which is the tidier answer when
the image was built with a user for the job. `HOME` is `/app` either way, so npm and its like
have somewhere of their own to cache.

So the remote needs docker and nothing else — no node, no npm, no version of anything on it.
From there it is an ordinary container of ours: the same stopping, the same finding it again
after a restart. The folder stays on the remote, so what the install
line writes into it outlives the container.

**Podman does in docker's place.** On a remote that has podman and no docker the same config runs
as it is: the agent there finds podman by itself ([Docker or podman](remotes.md#docker-or-podman)),
and runs the same lines with it. Where podman is rootless, run by the agent's own user, two words
of them are podman's:

    podman run -d --init --name serviceman-google-docs-writer --label serviceman.service=… \
        --volume <folder>:/app --workdir /app --userns=keep-id --user 1000:1000 \
        --publish 127.0.0.1::8090 docker.io/library/node:26-alpine /bin/sh -c "bin/run"

- **`--userns=keep-id`**: a rootless podman gives the users of a container numbers of their own on
  the remote, and the folder is none of theirs. With it the user has the same number inside as
  outside, so the program writes its folder, and what it writes is that user's.
- **The image by its whole name**: docker reads `node:26-alpine` as
  `docker.io/library/node:26-alpine` and `grafana/grafana` as `docker.io/grafana/grafana`, and podman
  reads a short name so only where the remote's `registries.conf` says. An image built on that
  remote is written `localhost/<name>`, as podman names it.

A `user` the service names is what it is on docker: `node:node`, number 1000 in the image, writes
the folder where the agent's user is 1000 too. `root` runs without `keep-id`: inside a rootless
podman it is the agent's user, so what it writes is not root's but that user's.

**A program that installs itself gets a folder of serviceman's own.** With no `cwd` in the
config it is `<name>.<suffix>` — `google-docs-writer.07c20748` — under `data/services` on this
host, and under `services` in the agent's folder on a remote. The suffix follows the name and
never changes, so `update` and every restart find the same folder, and nothing made there by
hand can ever be mistaken for it.

**An install always starts from nothing.** A folder serviceman made is emptied before the
install line runs, so `git clone .` means what it says, and it is taken away again if the line
fails — half an install is worse than none, because the next try would meet its own leftovers
and fail on those instead. A folder **you** named in `cwd` is never emptied and never removed;
what an install line does in there is between you and it.

**Uninstall means gone.** A program that leaves the config is stopped — it is serviceman's own
child, and leaving it would leave an orphan nobody adopts — and the folder serviceman made for
it is removed with it. A folder **you** named in `cwd` is yours and is never touched: serviceman
takes away only what it put there. On a remote the agent does the removing, and refuses any
path that is not inside its own home.

What is left behind on a remote that was offline at that moment, or by a container of a
service that was removed, is written down in [orphans](orphans.md) — a case that is not
resolved yet.

A step that fails stops what it was part of: a failed install fails the start and the reason is
on the waiting page. A failed stop line does not keep the program alive — it is signalled all
the same, and the log carries what the line said.

There is no `start` line, because that is `command`, and no `sleep` or `wake`: a program that
sleeps is a program that was stopped, and waking it is starting it again. Its stop line runs
with `SERVICEMAN_REASON=idle` when the idle clock is what stopped it.

**A program may name a `remote` or a `#tag`**, the same as a container. The agent over there
runs the install line, keeps the child, and serviceman reaches it down the same tunnel. What
that remote needs is whatever the two lines need — for the one above, git and node.

**With a `publish.port`** the program is a service like any other: an address wakes it, the
idle policy stops it. Each of its lines finds that port as `PORT`, so `bin/run` listens where it
is told and the port is written once; an `env` that names `PORT` itself wins. **Without one**
it answers nowhere — a socket, a tunnel, a job — so it carries no `publish` at all and it starts
with serviceman (`"start": "always"`).

A program runs as one copy. The agent keeps the last of what it prints, and the waiting page
reads it while the program comes up. When it ends, its last lines come to serviceman with the
word that it ended, so its page says why, a program that ends at once too. The agent stops the whole process group, so a shell line
takes its children with it.

serviceman stops none of its programs when it stops itself: a program goes on running on its
remote, as a container does, and the next serviceman takes it back when its agent dials in,
as old as it was, a program with no port too. A restart of the agent touches none of them
either: a program goes on running, and the agent that starts next takes it back by the note the
one before it left, with the last of what it printed. So a program is stopped by stopping its
service; restarting serviceman or its agent does not stop it.

### A device of the remote

A program that emulates a phone or a computer is slow without the processor's virtualization, which
linux offers as `/dev/kvm`. A program run in an image is given it where its entry asks:

```json
{
    "name": "phone",
    "type": "shell",
    "remote": "vps1",
    "image": "node:26-alpine",
    "devices": ["/dev/kvm"],
    "command": "bin/run",
    "publish": {"host": "phone.example.com", "port": 8080}
}
```

The line that runs it gets the device, and a way to open it, since the program is no root there and
the device opens to root and to one group:

    docker run -d … --device /dev/kvm --group-add 993 … node:26-alpine /bin/sh -c "bin/run"
    podman run -d … --device /dev/kvm --group-add keep-groups … docker.io/library/node:26-alpine /bin/sh -c "bin/run"

- **docker**: `993` is the number of the device's group on that remote, looked up when the container
  is made: the image need not know a group of that name.
- **rootless podman**: `keep-groups` leaves the program the groups of the agent's user, so what that
  user opens, the program does.

It and [the video card](#the-video-card) are all there is to ask for: a disk, the memory or the screen
of a remote is refused, and a docker service names its devices to docker itself, in `run_args` or in
its compose file. In the
app's **Settings** it is **Device** in **Runtime**, for a program in an image alone, under **More** until
it is given. `bin/configure`, `bin/build` and the lines of `lifecycle` are not given it. With a `user` of its own in the entry the
program is no longer who the device was opened to: docker's group lets it in all the same, a
rootless podman only where the agent's user is in that group.

The remote must have it, and let its agent's user, or docker's group, open it: its page says which
([/dev/kvm for its apps](remotes.md#devkvm-for-its-apps)). Where it does not, the app is not put
there, moved there or started, and the answer says why: `No /dev/kvm on vps1`, or `/dev/kvm disabled
on vps1`. What runs already goes on.

What it gives is the kernel's virtualization and no more: no file, no memory and no other program of
the remote. It is a door into the kernel all the same, one an app that is not given it does not
have: ask for it where the app has a use for it.

#### The video card

What draws pictures with a model, or encodes video, is many times faster on a video card. A program
run in an image asks for it as `"devices": ["gpu"]`, and is given it where its remote has one open.

**It is a wish, where `/dev/kvm` is a need.** On a remote with no card, with a closed one, or with an
agent from before it, the app is put there, moved there and started all the same, and computes on the
processor. So the program looks for a card itself, and its page does well to say which of the two it
computes on. The page of a move says it beforehand.

It is given the nodes linux has for computing on a card, as they are when it starts:

    docker run -d … --device /dev/dri/renderD128 --device /dev/kfd --group-add 992 … node:26-alpine /bin/sh -c "bin/run"
    podman run -d … --device /dev/dri/renderD128 --device /dev/kfd --group-add keep-groups … docker.io/library/node:26-alpine /bin/sh -c "bin/run"

- **`/dev/dri/renderD128`**, and the next number for each card more: Vulkan, OpenCL and video go
  through it. Never `/dev/dri/card0`, which is the screen.
- **`/dev/kfd`** beside it, where the remote has it: AMD's ROCm computes through it.
- **`nvidia.com/gpu=all`** for a card with NVIDIA's own driver. It is no node but a name that docker and
  podman know once NVIDIA's toolkit is on the remote ([An NVIDIA card](remotes.md#an-nvidia-card)). It
  brings the card's nodes, `/dev/nvidia0` and the others, and the driver's libraries, for CUDA and for
  Vulkan.

The libraries that speak to the other cards, Mesa's or ROCm's, are not given: the image or the app
brings them. NVIDIA's are built for glibc, so an app that uses them takes an image that has it,
`node:26-slim` and not `node:26-alpine`. The card of a VM, which draws on the processor, is
not one to an app.

A card that came or went, or was opened or closed, makes another container of the app at its next
start. What runs goes on as it is. The page of each remote says how its card stands, and opens a closed
one ([The video card for its apps](remotes.md#the-video-card-for-its-apps)).

It gives no file, no screen and no other program of the remote, but it is shared: an app can take all
of the card's time and memory from whatever else draws or computes on it, a desktop too. A card built
into the processor has no memory of its own and takes the remote's, and what an app takes of it there
no memory limit of its container counts.

**A later version may ask for it too** ([in one call](#an-app-put-on-a-remote-in-one-call)): an app
that has none has it from that version's start on. Where that version does not start, the one before
goes on without it. Taken off by its tick in **Settings** it stays off: the entry says `"gpu": false`
then, and whatever its versions ask for, only the tick brings it back.

## Policy

| Field              | Default                  | What it does                                                              |
|--------------------|--------------------------|---------------------------------------------------------------------------|
| `start`            | `on_demand`              | `on_demand` starts at the first request. `always` starts with serviceman. |
| `stop_after_idle`  | `10m`                    | Stops the service after this much quiet. `false` keeps it up.             |
| `start_timeout`    | `120s`                   | How long a start may take to answer before it counts as failed.           |
| `start_tries`      | `2`                      | Starts that may fail in a row before serviceman stops trying.             |
| `request_timeout`  | `60s`                    | A request with no answer for this long gets 504. `false` waits forever.   |
| `instances`        | `{min: 0, max: 1}`       | How many copies of the service may run. See below.                        |
| `concurrency`      | unlimited                | Requests one instance takes at once. The rest wait in line.               |
| `warmup`           | `{queue: 1, wait: "2s"}` | When the line is long enough to start another instance.                   |
| `scale_down_after` | `2m`                     | An extra instance with no work for this long is stopped.                  |
| `restart`          | `on_failure`             | What follows a program that stops by itself. See below.                   |

Durations are `500ms`, `30s`, `10m`, `2h`, `1d`. A plain number is seconds.

**A service that cannot start is not asked forever.** A broken command, a missing setting, an
image that is not there — none of those get better by being tried again on every request, and
each try repeats the whole cost: the clone, the install, the pull. After `start_tries` starts
that failed in a row serviceman gives up (`service_gave_up`), and every request after that is
answered from what is already known — no work, the same reason, at once.

Three things are a change, and each one lets it try again: **you asking** (the Start button, or
`POST /api/v1/services/<name>/start`), **its remote coming back**, and **its definition being
edited**. The log says so with `service_try_again`.

**A Stop by hand holds.** A service you stop (its Stop button, or
`POST /api/v1/services/<name>/stop`) is started again by nobody but you: not when its definition
is saved, not when its remote dials in, not when serviceman starts, until you press Start,
Restart or Update. serviceman keeps those names in `data/held.json`, and the page says
"stopped by hand: only Start starts it again". A save never starts a service that was stopped:
a changed definition takes the old one's place as it was, running or stopped. A service that
starts at the first request still wakes on a visit, as its policy says.

`restart` is `on_failure` (a bad exit code brings it back), `always` (any exit brings it
back) or `never`. serviceman waits a second before the first restart and doubles the wait
up to thirty seconds; a program that ran half a minute starts that count again. It applies
to programs — a container is restarted by docker, through `run_args`. Stop, or taking it out
of the config, in that wait calls the restart off (`program_restart_cancel`); a start of any
kind in it is the restart.

An `always` service is never stopped by the idle policy. A service with requests in flight
is never stopped either — the clock starts when the last one finishes.

### When a service counts as ready

serviceman asks the service for `/` and waits for an answer. Any answer counts — a 404 and a
500 are still something inside speaking HTTP — and the request goes through the same pool the
visitors will use, so a service on a remote is asked down its own tunnel with the header
`user-agent: serviceman-probe`.

An open port is not enough on purpose: docker publishes the port before the app inside binds
it, so a socket that connects only proves docker is there, and the first visitor would meet a
reset. A port that answers nothing for `start_timeout` fails the start. A start that is
merely slow says so in the log after ten seconds and carries on waiting.

A wrong `publish.port` looks like a slow start, so every few seconds the remote is asked where
the service does listen: which sockets the program and what it started hold, as `ss -tulpn` there
lists them, or which are open inside the container. One that took another port is said at once,
on its page, in the log and in the reason of a failed start — `listening on 8099, not on 8082`
— and **Use port** beside that one on its page puts it in its settings, and in the compose file of a
service kept as a folder, and starts it again. One that listens at an address nobody asks, on
127.0.0.1 inside its container or on `[::1]` alone on its remote, is told which to listen on.
An image with nothing in it to look with says the ports it opens; where nothing says any, the
reason ends in the port to look at: `check publish.port (5000)`

### Stopping a service

`policy.stop_timeout` is how long a service is given to stop by itself before it is made to.
Unset, each kind keeps its own: **ten seconds for a container**, which is what docker gives, and
**five for a program**.

What is stopped is never one process. A shell line is a chain — `bash` → `npm` → `sh` → the
server — and neither bash nor npm passes a signal on, so the process serviceman started is not
the one holding the port. serviceman signals the whole process group and waits for the whole
group: the stop is over when nothing of it is left, not when its first process went.

A service that takes the whole timeout every time it stops never received the signal at all.
The log says so — `program_killed` for a program, `container_killed` for a container — and the
cure is in the program, not in the timeout: a `command` that ends in `exec` is one process, and
one process stops in milliseconds.

    bin/run:  #!/bin/sh
              exec node src/http.js

`exec npm start` is not enough: npm makes its own child and drops the signal on the floor.
`notes/signals-through-a-process-chain.md` has the measurements.

Every container serviceman makes is run with `--init`, because the trap has a second half: a
program that is pid 1 of its container never receives a signal it has no handler for — the
kernel throws it away, `pid_namespaces(7)` — so even a perfect `exec` chain would sit out the
whole timeout. With `--init` docker's own init is pid 1 and the program is its child, with
ordinary signal rules. The spec hash carries a version of the run line itself, so containers
created before the flag are replaced on their next start — storage survives the replacement,
anything written inside the container goes, as always.

## More than one instance

```json
"policy": {
    "instances": {"min": 1, "max": 4},
    "concurrency": 10,
    "warmup": {"queue": 3, "wait": "1s"},
    "scale_down_after": "2m",
    "request_timeout": "30s"
}
```

With `concurrency` set, an instance takes that many requests at once and the rest wait in
line. The line is what drives the pool:

- A new instance starts when `warmup.queue` requests wait, or when one request has waited
  `warmup.wait` — whichever comes first, and only while fewer than `instances.max` are up.
- A request that reaches `request_timeout` — waiting in line or waiting for the answer of
  the service — is answered with 504. The clock starts on an awake service; a cold start is
  `start_timeout`'s business.
- An extra instance with no work for `scale_down_after` is stopped. The pool never shrinks
  below `instances.min` (or below one, while the service is awake).
- `stop_after_idle` still stops the whole service, `instances.min` included; the next
  request starts the first instance, and the rest of `min` warm up behind it.

Without `concurrency` there is no line, so the pool never grows by itself — `warmup` needs
`concurrency` to mean anything.

### The pool follows the work

`warmup` grows the pool once visitors are already waiting. `autoscale` grows it before that,
from how full the pool is:

```json
"policy": {
    "instances": {"min": 1, "max": 6},
    "concurrency": 4,
    "autoscale": {"busy_up": 0.7, "up_for": "10s", "busy_down": 0.2, "down_for": "2m", "cool_down": "1m"}
}
```

`busy` is the share of the pool that is working — requests in flight and in line, over what the
running copies can take at once. Every five seconds serviceman looks:

- **busy at or over `busy_up` for `up_for`** — start as many copies as the load asks for, up to
  `instances.max`.
- **busy at or under `busy_down` for `down_for`** — stop one copy, never below `instances.min`
  (or below one). The emptiest copy goes; one with a request in flight is left alone.
- **nothing at all for `cool_down` after a change** — the pool cannot flap on one number.

The two thresholds must differ, and `busy_down` under `busy_up` is checked at load.

**A slow start moves the line.** A copy that took ten seconds to answer must be started before
the pool is full, or every visitor after it waits through another ten. serviceman remembers how
long the last copy took and lowers `busy_up` by 0.02 for every second of it, never below
halfway to `busy_down`. The log says where the line stood: `busy 0.82 of 0.50 for 12.000s`.

Leave `autoscale` out and nothing scales by itself — `warmup` and `scale_down_after` behave
exactly as before.

Extra containers are named `serviceman-<name>-2`, `serviceman-<name>-3`, and so on. Every
instance of a docker service shares the same volumes — the service must be ready for that.

## type: docker

```json
{
    "name": "grafana",
    "type": "docker",
    "remotes": ["vps1"],
    "publish": {"host": "grafana.example.com", "port": 3000},
    "image": "grafana/grafana:latest",
    "env": {"GF_SERVER_ROOT_URL": "https://grafana.example.com"},
    "volumes": ["/srv/grafana:/var/lib/grafana"],
    "network": "backend",
    "run_args": ["--memory", "512m"],
    "args": []
}
```

| Field      | What it is                                         |
|------------|----------------------------------------------------|
| `image`    | Required. The image to run.                        |
| `env`      | Names and values for `--env`.                      |
| `volumes`  | Storage. See below.                                |
| `network`  | The docker network to join.                        |
| `databases` | The databases it picked in its Data tab, each one variable of its env: [an app picks one](databases.md#an-app-picks-one). |
| `folders`  | The folders it picked there, `[{"path": null, "env": "FILES_DIR"}]`, `null` for one kept for it: mounted at `/data/files` (an app's **Data** tab, below). |
| `init`     | `false` leaves docker's `--init` out, for an image that has to be pid 1 itself — one built on s6-overlay quits otherwise. Default `true`. |
| `run_args` | Anything else for `docker run`, written as a list. |
| `args`     | The command line for the image itself.             |

serviceman runs `docker run -d --name serviceman-<name> --label serviceman.service=<name>
--publish 127.0.0.1::<port> ...`. Docker picks the host port, serviceman reads it back with
`docker port`, so two services never fight over a number.

**Pull**, under **⋯** on the service's page, fetches the image again. A tag is not a version — `:latest`, or
`:24`, or anything else somebody pushes over, is a name for whatever was published under it
last — and a remote that already has an image by that name never asks again. This is the ask.
Then it asks the container which image it was made from: where that is not the image the name
stands for now — a different one came down, now or before, by this pull or by a `docker pull`
on that remote — the container is taken away and made from the image the name stands for, and
a service that was running is running again at the end. Where the container is already of that
image, nothing is touched. `POST /api/v1/services/<name>/pull` is the same thing without the
page.

The container is kept when the service stops, so the next start is a `docker start` and the
logs stay. serviceman recreates the container when the definition changes — image, port, env,
volumes, network, run_args or args. It carries the fingerprint of the definition as the
`serviceman.spec` label and compares it at every start.

### A folder of its own

A docker service can be a folder on its remote instead: what runs, with what and how is its
compose file, and `serviceman.json` keeps where the folder is, the port it answers on and its
address. serviceman runs `docker compose up -d` in that folder at the first visit and `docker
compose stop` when nobody visits, the lines you would type there: `docker compose stop`, `start`
or `down` by hand do the same, serviceman away too. The folder is taken as it is: nothing in it
is written for serviceman, and serviceman writes nothing in it but a database picked in its Data
tab ([below](#a-database-in-a-folder)). The remote's Docker needs its Compose plugin, which
Ubuntu's `docker.io` comes without: `apt-get install docker-compose-v2`.

```json
{"name": "echo", "type": "docker", "remote": "server", "publish": {"host": "echo.example.com", "port": 80}, "cwd": "/srv/echo"}
```

    /srv/echo/
        compose.yaml    what runs
        env             its settings and secrets, read by compose.yaml's env_file
        data/           what it keeps
        bin/            its own scripts

```yaml
services:
  web:
    image: docker.io/traefik/whoami
    ports:
      - "127.0.0.1:18080:80"
    env_file: env
    volumes:
      - ./data:/data
```

serviceman runs compose as `docker compose --project-directory <cwd>`, which is the folder as
`docker compose` typed in it takes it: the file compose finds there (`compose.yaml`,
`compose.yml`, `docker-compose.yml`), the project named after the folder, the env files beside
it. Visitors reach the container that publishes `port`, the port inside, as `docker compose ps`
lists it: at a fixed port (`127.0.0.1:18080:80`) or at one docker picks (`127.0.0.1::80`). A
folder of several services, an app and its database, starts and sleeps whole. Its logs are
`docker compose logs` there, and its Shell opens in the container that publishes the port. The
remote's door, serviceman away, wakes it with `docker compose up -d` in the folder. `env` has
no dot, so it shows in a listing and is not taken for compose's own `.env`.

`cwd` is a path from `/` on the one remote `remotes` names. `image`, `env`, `volumes`,
`network`, `init`, `run_args`, `args`, and the folders of its Data tab are written in its
compose file, not here: serviceman refuses them beside `cwd`. It does not read the
compose file either: an image is fetched by `docker compose up -d` at the first start, not ahead
of it. **Pull**, under **⋯**, runs `docker compose pull` there, then asks each
container there which image it was made from; where one is older than its name stands for now,
a running service is stopped and `docker compose up -d` makes it again, and an asleep one is
made from the new image at its next visit. Where none is older, nothing is touched. A
container already running there, started by serviceman or by hand, is taken as it is; a compose
file changed meanwhile is applied by the next `docker compose up -d`. A folder that systemd
units of its own also start and stop has two keepers: turn those off once serviceman runs it.

**New service**, **App folder**, makes one from a folder on this computer or a `.zip` of it
holding a compose file, in `services/<name>` on the remote, as
[Edit from the control page](#edit-from-the-control-page) says. Under **⋯** on its page, **Upload
folder…**, **Upload zip…** and [**Connect GitHub…**](#a-new-version-from-github) (`github` beside `cwd`)
replace it as an [app folder's](#a-new-version-of-an-app-folder) is replaced: `docker compose stop`, everything
but `data/` swapped, then `docker compose up -d`. The list and its page call it **Compose**.

**New service**, **Image**, on one remote and as one instance, writes the image as such a
folder on **Create**: a `compose.yaml` that runs it as `docker run` would, on a port of the
remote's loopback (`127.0.0.1::<port>`) with docker's init, its variables in `env`, and its
kept paths under `data/` (`/var/lib/grafana` is `./data/var-lib-grafana`); `serviceman.json`
keeps the folder. `env` holds each value in double quotes with `\`, `"` and `$` escaped, so
compose reads it as typed. Who may read `env` is the remote's default, as for every file sent
there: `chmod 600 env` in the folder closes it to others.

#### A database in a folder

A database picked in its **Data** tab is kept beside `cwd` as `databases`, as an image's is
([an app picks one](databases.md#an-app-picks-one)), and written into the folder at every
start, before `docker compose up -d`, where compose reads it: the database's own user and
password are serviceman's to give, and `compose.yaml` stays yours. Its variable goes into
`env`, in a block between two lines of serviceman's, every other line of `env` as it was, and
`env` is made when there is none:

    TZ=UTC
    # serviceman: the databases picked in its Data tab, written at every start
    DATABASE_URL="mysql://shop:<password>@serviceman-db-mysql-1:3306/shop"
    # serviceman: end

A `compose.override.yaml` beside `compose.yaml`, which `docker compose` reads by itself, gives
that `env` to the service that publishes `port`, as `docker compose config` names it, and puts
it on the `serviceman-databases` network beside its own, where it reaches the server by its
name:

```yaml
# Written by serviceman at every start, for the databases picked in its Data tab
services:
  "web":
    env_file: env
    networks:
      - default
      - serviceman-databases
networks:
  serviceman-databases:
    external: true
```

`docker compose up -d` typed in the folder afterwards, or run by the remote's door with
serviceman away, makes the same container. A database picked while it runs stops it and starts
it again, its container made with the database; an asleep one finds it written at its next
start. With none picked, the block goes from `env` and serviceman's `compose.override.yaml` with
it. A `compose.override.yaml` of your own, its first line not that one, is never written over:
a pick is refused, saying so, and a start with a database picked stops with the same words.
Move what it holds into `compose.yaml`, and pick again. `env` holds the database's password:
`chmod 600 env` in the folder closes it to the remote's other users.

## What a start shows

A first start of a docker service is mostly a download, and a fat image is minutes of it. That
is a step with a name of its own: the waiting page and the service page say

    Downloading vbarbarosh/notes — 56% · 256.35MB of 458.43MB · 54.50MB/s · 4s left

with a bar that follows it, and the log keeps every line docker printed as `docker_stdout`.

The numbers come from docker itself, one layer at a time. Four things are worth knowing:

* **docker only draws progress for a terminal.** Through a pipe it drops every message that
  carries a progress bar — see `Display` in moby's `pkg/jsonmessage` — so the pull is run
  through `script -qefc 'stty rows 40 cols 160; <docker> pull <image>' /dev/null`, which gives it
  the terminal it is looking for, and podman one of a size to draw on. A remote without `script`
  (util-linux) still pulls; it just cannot say how far it is, and says so once as
  `docker_pull_no_pty`.
* **docker has no overall percentage**, only per-layer bytes, and it names a layer's size only
  when that layer starts downloading. The percentage here counts the layers it has named and
  treats the ones it has not as an average of them — an estimate while it lasts, exact by the
  end. Without it the bar would walk backwards every time a new layer arrived.
* **podman names each layer with its size**, so there the percentage counts the bytes.
* **A download may take hours.** It is given up once docker printed nothing for ten minutes.

Everything else a start does says so too: `creating container from <image>`, `starting
container` for one already there, and, past three seconds of silence, what is being waited for
and whatever the service itself is writing.

## Storage

A service that keeps data gets a `volumes` list. **The short form is a path and nothing else**
— the same line a program of the shell kind writes:

```json
"volumes": [":/app/data"]
```

That says: this path survives the container being made again, and everything else the container
writes goes with it. There is nothing to name — the agent keeps the folder itself, under its
own directory on the remote that runs the container:

    ~/serviceman-agent/data/<service>/app-data   →   /app/data

A remote that runs a container with such a path needs an agent new enough to say where it
lives; an older one is told to run `bin/update` and nothing is started with a path that cannot
be resolved. **A service that keeps anything runs on one named remote** — the folder is there
and goes nowhere, so `remotes` may not be a list or a `#tag`.

Write a source before the path for the cases that need one — a named volume other services
share, a folder that already exists — as a string the way docker takes it, or as an object:

```json
"volumes": [
    "grafana-data:/var/lib/grafana",
    "/srv/grafana/conf:/etc/grafana:ro",
    "data/uploads:/uploads",
    {"source": "/mnt/big/photos", "target": "/photos", "readonly": true, "create": false}
]
```

| Field      | What it is                                                                          |
|------------|-------------------------------------------------------------------------------------|
| `source`   | A named docker volume, or a folder on that remote. Empty: a folder the agent keeps for this service. |
| `target`   | Where it appears inside the container. It starts with `/`.                          |
| `readonly` | `true` adds `:ro`.                                                                  |
| `create`   | Make the host folder if it is missing. `true` by default, ignored by named volumes. |

A source with a `/` in it is a folder on the remote; a source without one is a named docker
volume — the same rule docker uses. Write a folder as an absolute path: a relative one is read
against the config folder on this host, which means nothing on the remote that runs the
container. `~` is the agent's home.

The agent makes a missing folder before it starts the container. Without that, docker makes
it as root and the service cannot write in it.

## type: external

```json
{
    "name": "rockpool",
    "title": "Terminals",
    "type": "external",
    "publish": {"host": "terminals.example.com"},
    "upstream": "127.0.0.1:7000"
}
```

Something that already runs, and keeps running whatever serviceman does: another program with
its own supervisor, a box on the network, a tool you start by hand. serviceman gives it an
address and passes requests on.

| Field      | What it is                                                      |
|------------|-----------------------------------------------------------------|
| `upstream` | Where it already answers, as `host:port`. Plain HTTP. Required, unless `socket` is given. |
| `socket`   | Instead of `upstream`: the socket file it listens on, from `/` or `~/`. |
| `remote`   | The remote it runs on, when that is one of the remotes. Optional. |

### Something already running on a remote

With `remote`, `upstream` is an address **on that remote**, and serviceman reaches it through
that remote's link, the way it reaches a service it started there. Nothing is opened on the
remote and nothing else needs a route to it — a port bound to its loopback is enough.

```json
{
    "name": "logline-ui",
    "title": "Logline",
    "type": "external",
    "remote": "server",
    "publish": {"host": "logline.localhost"},
    "upstream": "127.0.0.1:8081"
}
```

It is still never started or stopped. When the remote's link is down a visitor gets 502, the
same as for a service that does not answer, and it answers again the moment the link is back.

### Something listening on a socket file

With `socket` in place of `upstream`, its program listens on a socket file, and serviceman passes
every request into that file: on the remote `remote` names, through its link as a forward carries
a connection, from `/` or `~/` (`~` the home of the user the agent runs as there); or, with no
`remote`, on serviceman's own side, where a path from neither is inside serviceman's state folder,
as a forward's socket that lands there is: `sockets/agency.sock` is `data/sockets/agency.sock`
under `bin/run`, the folder its container shares, and every card says it so. Its folder there is
made by serviceman, owned as `data/` is, so the program can listen in it at once. A remote's door
hands its names to serviceman, which carries them in. This is what **Socket** adds, on
**Services**.

```json
{
    "name": "agency",
    "type": "external",
    "remote": "laptop",
    "publish": {"hosts": ["agency.apps.example.com", "agency.localhost"]},
    "socket": "~/agency.sock"
}
```

Until the program listens there a visitor gets 502, and the address answers the moment it does.

It is never started, never stopped, never reaped — **Start** and **Stop** are refused, and
only its cards are left on the control page. `publish` is
the address it answers on here; there is no `publish.port`, because nothing has a port
*inside*. When it stops answering a visitor gets 502 and the address stays as written, since
there is nothing serviceman could restart.

## type: files

```json
{
    "name": "notes",
    "title": "Notes",
    "type": "files",
    "publish": {"host": "notes.example.com"}
}
```

A folder of files, a page or an app with no server of its own: serviceman reads them the
moment they are asked for, and nothing is started, stopped or put to sleep. Any address the app
keeps for itself that names no file (`/notes/42`) is answered with its `index.html`, so a page
reloaded where it left off is the page again; an address that names a file that is not there
(`/app.js`) is a 404. Nothing outside the folder is read. On a path of a shared name
(`tools.example.com/notes`) its files are served from that path down, its folder holding them
at its root.

| Field    | What it is                                                                                  |
|----------|---------------------------------------------------------------------------------------------|
| `folder` | Where its files are, read from the config's own folder. Optional: without it they are kept by serviceman, in `apps/<name>` of its state folder. |
| `github` | The repository on GitHub they are taken from, `https://github.com/you/games`, or a folder in it. Optional: **GitHub** on **Services** writes it, and **Update** takes them from there again ([An app from GitHub](#an-app-from-github)). Beside a `folder` it does nothing. |

There is no remote, no port and no copies: it is served by serviceman itself. On a remote's
door ([Remotes](remotes.md)) its name is handed to serviceman as any other. **Start** and
**Stop** have nothing to do, and it has no log of its own.

### An app sent to serviceman

An app of files goes in as a zip of its folder, with one call, through the control socket or the
control port, with the owner's token or one given the `apps` right
([a token for every caller](deploy.md#a-token-for-every-caller)):

    curl -T notes.zip -H "Authorization: Bearer $TOKEN" --unix-socket data/serviceman.sock http://localhost/api/v1/apps/notes

A token kept to the apps it makes sends a new name and the names it made, and is refused any
other with a `403` that says so; `GET /api/v1/apps` answers the apps it may send to, each
`{name, kind, address, public}` ([Apps from a coding agent](mcp.md#the-token)). A token given
`apps_read` alone lists every app, those on its remotes too, and sends none. An app that needs a program of its own
goes to a remote, [by one call as well](#an-app-put-on-a-remote-in-one-call).

**On serviceman's page** it is one drop: **Services** has a card to drop the zip, the folder or one
`.html` page on (or click and pick a zip or a page), named after the file, `My Notes.zip` as
`my-notes`, `2.html` as `2`. The card answers with the link that opens the app here and Open, and
the name it has outside; under it, every service as a card, a click opening it, and a search box over
them (**Finding a service**, below). A folder dropped is
zipped in the page and sent the same way, and so is a page, as the `index.html` of an app of its
own. What is none of them is said on the card at once, for what it is (`photo.png: it is a PNG
picture, not a zip`, a zip cut short, several things dropped at once), and nothing is sent;
serviceman says the same of a body that is no zip.

**Services** shows every service as a card that opens it at its address, whatever runs it, or, by
**Table**, as a row each. Three kinds of them are apps: a page of files; an app folder, a program run
as `bin/run` in a folder of its own, here or on a remote, as the New service form makes it ([a new
version of an app folder](#a-new-version-of-an-app-folder)); and an app on a socket. What is said of
every app holds for these: a name under the apps domain, a port of its own on the tailnet and the
wall in front of every app are given to them, and to no docker image, plain program or something
already running. **Upload…** and a drop on the card are for a page and an app folder, the kinds
that take one; where one has a repository on GitHub its card has **Update** instead, and still takes a drop.

**Socket**, in the drop card on **Services**, adds one whose program listens on a socket file
([something listening on a socket file](#something-listening-on-a-socket-file)). It is a page of
its own, `/services/new/socket`, step by step: its name, then where its socket is, serviceman's own
`data/` folder (chosen as it opens) or a remote, and the file, `data/sockets/<name>.sock` or
`~/<name>.sock` there unless another is typed. It answers at once at the names an app gets, a line
over the cards saying the file to set the program to, with **Copy**, and that it waits for the program:
the program makes that file when it starts listening (serviceman makes only its folder), and until then the address answers 502. Its card says the file the same way and has **Copy socket** in place of
**Upload…**; its **Settings** change the socket too. The same through the control door, with a token given the `apps` right:
a token puts an app on a remote it sees alone, and at the socket named after the app, `~/agency.sock` there or
`data/sockets/agency.sock` on serviceman's side, since a visitor of the app's names is passed into whatever listens on that
file; any other file, `/var/run/docker.sock` say, is the owner's to name, and refused to a token (`403`).

    curl -X PUT -d '{"socket": "~/agency.sock", "remote": "laptop"}' -H "Authorization: Bearer $TOKEN" --unix-socket data/serviceman.sock http://localhost/api/v1/apps/agency/socket

A card is its app's: **Upload…** picks a zip or a page for it, and a zip, a folder or a page
dropped on the card goes the same way, as that app's new version whatever the file is called. An
app of its own folder takes a zip or its folder, never a page: it goes in as its page's **Upload
zip…** puts it, its `data/` kept as it is on its remote, and a line over the cards says
once it runs.
**Details**, or a click on its row in the table, opens the service's page, `/services/<name>`, where
everything else of it is. In its **Settings** are its name, its **Auth**, one of the walls or none
([behind a wall at every address](#behind-a-wall-at-every-address)), and its public addresses,
the names a remote's door answers for it: **New address** asks the name, the remote whose door
answers it, and the wall in front, `authwall` where there is one; a name that door answers with
another service is refused. The addresses of Apps, a page that Services took in, lead on:
`/apps/<name>` to the service's **Settings**, `/apps/<name>/data` to its **Data** and `/apps` to the
list.

Its **Data** tab, `/services/<name>/data`, is what the app is given, a row each, every row one
variable of its env; with nothing yet, a tile for each thing it can be given, and why not where it
cannot. One pressed opens a row under the others, one at a time, and nothing is written before its
**Add**: **Cancel**, or Esc in one of its fields, takes it away. A row that is there is kept as it is
changed. **+ Database** picks a database of the [Databases](databases.md) page on the
app's own remote, or, for a program, one [brought to it](databases.md#its-port-on-another-remote), `DATABASE_URL` unless renamed (a MongoDB's `MONGODB_URL`): it is written into
the app's config as `databases` and handed to it at every start as its own user's URL, an Adminer
opening on it logged in ([an app picks one](databases.md#an-app-picks-one)); a CouchDB comes as its admin,
`COUCHDB_URL` with `COUCHDB_SECRET` beside it ([for a wall's users](databases.md#couchdb-for-a-walls-users)).
**New database…** opens [New database](databases.md#new-database) with the app ticked.
**+ Folder** is a folder kept for it, in the agent's `data/<app>/files` on its remote, or a folder
of that remote [picked from a list](remotes.md#a-folder-of-a-remote-picked-from-a-list), never
one of the system's own, made when it is not there: written into the config as
`folders`, `FILES_DIR` unless renamed, it is mounted at `/data/files` (`/data/files-2` for a
second) for an app in a container and its variable says so, and a program on the remote finds
the folder's own path. **+ REST** is a sketch for now, kept in the browser that set it:
`REST_URL`, its documents kept by serviceman. A name can be changed (`DB_URL`), and two rows
never take one unasked (`DATABASE_URL_2`). A page takes REST alone, at its own `/_data/`; an app
serviceman does not start is handed no database and no folder. **Remove** goes at once, with
**Undo** in its place.

A new name takes the addresses made of its name with it (`notes.localhost` is `wiki.localhost`,
`notes.apps.example.com` is `wiki.apps.example.com`), and an app of files its folder in `apps/`;
an address added by hand stays, and so does a folder the config names. The door rules that answer
for it, or put it in front of another as its wall, its secrets and the tokens kept to it go with
the new name too, on any service renamed, and so does what it stores on its remote
([Storage](#storage)): `data/notes` is `data/wiki` there. What ran under the old name is stopped,
never uninstalled, and the new name starts it on its first visitor. A name another service has is
a `409`, and so is one whose folder an app of that name left in `apps/`, or in `data/` on the
remote, and any new name while the remote that runs the app, or holds what it stores, is not
connected.

A name serviceman has not seen becomes a folder of files in the config and is served at once:
`201`; a known one gets the new version: `200`. A new app has two names. One is beside
serviceman's own, `notes.localhost` beside `serviceman.localhost`, as the New service form names
a service, and the computer serviceman runs on reaches it with no DNS to change: a name under
`.localhost` is that computer, in a browser and in its own resolver, and serviceman answers it
to that computer alone, never to the tailnet or a remote's door
([the image's doors](deploy.md#serviceman-in-a-container-with-tailscale-inside)). The other, once the config
has an apps domain, is under it, for outside:

```json
"apps": {"domain": "apps.example.com"}
```

`notes` then answers on `notes.apps.example.com` too. An app made before the domain gets its name
under it when the **Config** page saves the domain, written into its addresses as a new one gets it;
a domain moved takes the old names away and writes the new ones, and a name another service answers
is left to it. The answer says both: `address`, where it
answers here (`http://notes.localhost:8080/`), and `public`, its name outside (`null` with no
domain). A `_` in a name is a `-` in its addresses.

The zip is the app's folder, or one folder holding it, with its `index.html` at the top. Every
file of it goes, a `data/` too: nothing runs in a folder of files to keep one of its own. Its
files are written beside its folder and put in its place whole, so a visitor meets the old
version or the new one, never half of each; a zip that is broken, holds links, leads outside its
folder or has no `index.html` is a `400` and changes nothing. One app takes one zip at a time
(`409` for a second), and a name that is a service of another kind is a `409` too: a new
version of an app folder goes to `/api/v1/services/<name>/zip`.

From outside, one rule on a remote's door answers every app under the domain, each at its own
address, the sign-in in front: `"*.apps.example.com": {"service": "*", "auth": "authwall"}`
([A remote that takes the traffic](remotes.md#a-remote-that-takes-the-traffic)).

**The page of cells** is the domain itself, `apps.example.com`: a cell for every service whose own
address is under it, an app sent to serviceman or anything else published there, by name, each
with its state (running, asleep, starting, failed) and opening it on a click, on the port the page
was asked on. serviceman answers it on its own door, and through a remote's door where a rule
gives the bare name to `"*"` too, the pattern covering only the names under it:

```json
"inbound": {"*.apps.example.com": {"service": "*", "auth": "authwall"}, "apps.example.com": {"service": "*", "auth": "authwall"}}
```

**Every app on one page,** to type in a browser: `http://apps.localhost:3000/` on the computer
serviceman runs on, and serviceman's own name on the tailnet, `http://serviceman.tail1234.ts.net:3000/`,
on every device of it (its first word, `http://serviceman:3000/`, where MagicDNS is on, or its
tailnet address). A cell for every service, by name, with its state, opens it the way that browser
reaches it: at its name on this computer (`notes.localhost:3000`), at its own port on the tailnet
(`serviceman.tail1234.ts.net:3400`, below); one with no port of its own there, a docker image
say, or whose port does not listen, says so and opens nothing; the same search box stands over its
cells. `apps` is `apps.` and the rest of
serviceman's own name, as an app is named (`apps.example.org` beside `serviceman.example.org`). A name a service has is that service's,
and the page answers only at `/`. Through a remote's door neither name is a page: there only
the domain's is, where a rule gives it (above). **Settings**, at the top of **Services**, says both
addresses, each with its **Copy**.

**Finding a service.** The search box on **Services** and on the page of apps finds as navplace's
does. What is typed narrows the cards to those that have it in their name, their kind (`page`,
`app folder`, `socket`), their remote or their address, those found by name first, and on Services
to those that have it in their image or in another address of theirs, the last; a letter typed
anywhere on the page goes to the box. ↑ and ↓ move the outline among those found, and Enter
opens the outlined one as a click on it does: at its address on a card, its page in the table. Each
word is a search of its own: the cards show the last word's, and Enter opens the first one of every
word before it too, `notes mail` both.
Inside a word `/` joins parts that must all hold (`app/laptop`), `^` and `$` hold a part to the
start or the end of a name, and `!` turns a part around (`app/!laptop`). Upper and lower case are
the same, and Cyrillic letters are found by Latin ones, `pochta` finding Почта.

**The page and every app behind a wall:** one list in the card **Settings** opens on **Services**,
**Default auth**, under those addresses, puts the page of apps and every app behind the wall picked, an app
sent tomorrow too. The page asks it first on each of its names, and `/auth/…` there is the wall's
own, so the sign-in comes up on the name you typed; each app asks it at every address it has, as
its own pick would ([behind a wall at every address](#behind-a-wall-at-every-address)). An app
with a wall of its own keeps that one, and the wall itself is never put behind itself. While one
is picked there, an app with none of its own says **Default** and the wall's name under **Auth**, in its
**Settings** and in New service; back to open, each app is as its own pick says.
Through a remote's door, a rule that names a wall keeps it. In the config it is one field,
the name of the wall's service:

```json
"apps": {"auth": "authwall"},
"services": [
    {"name": "authwall", "type": "external", "publish": {"host": "authwall.localhost"}, "upstream": "127.0.0.1:3200"}
]
```

The same through the control door: `PUT /api/v1/apps` with `{"auth": "authwall"}`, or
`{"auth": null}` for none.

**On your tailnet, with nothing to set up:** every app has a port of its own on serviceman, so
every device of the tailnet opens it by serviceman's tailnet name, `notes` at
`http://serviceman.tail1234.ts.net:3400/`, with no domain, no DNS and nothing typed in Tailscale's
admin. **Services** shows each one's link on its card, under **tailnet**, and its page beside its
address. Whatever name a request on that port carries, it is that app's, behind the wall the app
stands behind, and nothing else is reached there: no other service, never the control page.

```json
"apps": {"ports": 3400}
```

**Over https, on the tailnet's certificate.** Where tailscale runs beside serviceman, as in the
image, serviceman asks it for the certificate of its tailnet name (`tailscale cert`) at the start
and once a day after, keeps it in memory, and every app's own port answers https with it:
`https://serviceman.tail1234.ts.net:3400/`, a websocket as `wss://`. A page there is a secure
context, so the browser lets it use the microphone, the camera, screen recording and the
clipboard. The same port answers plain http too: a program is answered where it asked, and a
browser's page visit by serviceman's tailnet name, its first word or its tailnet address is sent
on to https (`307`). **Services**, **Addresses** and the page of apps link the https address. The
tailnet gives certificates once HTTPS is turned on in its DNS settings, in Tailscale's admin, and
tailscale lists the names it gives one for (`CertDomains` in `tailscale status --json`): while
serviceman's name is not among them, serviceman asks for none, since tailscale would only refuse
it, and looks again every 10 minutes, so HTTPS turned on brings the certificate with no restart.
Until then, or with no tailscale, the ports answer http as before, and the log says why
(`tailnet_cert_error`, [Logs](logs.md)). Where there is none, **Health** has a card with its
reason and what mends it ([When something is wrong](remotes.md#when-something-is-wrong)), and the
bar on every page says it too, from its second check on, a minute after a start; HTTPS off for the
tailnet comes with a link to Tailscale's DNS page, where it is turned on. **Services** and
**Addresses** say it at once, in a note over their tailnet links, with tailscale's own words and
that link; each app's tailnet link says it is http and why, wherever it is shown: its card, its
page, **Addresses** and the page of apps.

**Or said on the Tailscale page alone.** **HTTP warning** on the Tailscale page, set to **Tailscale
page only** (`"apps": {"http_said": false}`; `PUT /api/v1/apps` with
`{"http_said": false}`), says it there alone, in a line beside the switch with the link to
Tailscale's DNS page: Services and Addresses show no note, no tailnet link says http, the page of apps
says nothing of it, and neither Health nor the bar lists or counts it. The links stay as they are,
over http; the log says why as before. Set on, every page says it again at its next look, with no
restart.

**Or by `localhost`, with no certificate.** A computer that runs the agent opens an app as a
secure context through a forward on its own loopback, `http://notes.localhost:5460`, which its
agent joins straight to the app's port here: nothing goes into the public log of certificates,
and nothing passes through serviceman ([Both ends on one remote](remotes.md#both-ends-on-one-remote)).
A phone runs no agent, and is left with https.

**Or off the tailnet, by localhost alone.** **On the tailnet**, in the **Settings** at the top of
**Services**, set off, gives the apps no port of their own (`"apps": {"ports": null}`;
`PUT /api/v1/apps` with `{"tailnet": false}`): no device of the tailnet opens one by serviceman's
name, the page of apps is not answered there, no certificate is asked of tailscale, so serviceman's
name goes into no public log, Health warns of none missing and the Tailscale page says none is
wanted, and Services and Addresses show no tailnet link. A remote with an agent opens them by
localhost through a board published on it ([App boards](#app-boards)); a device with no agent, a
phone, opens none. Set on, they have their ports again.

**The Tailscale page,** on Home, shows everything serviceman does with tailscale in its image,
in three cards: on the tailnet and by what name, with its address, tailscale's version and the
way out to the tailnet (tailscale's proxy, or straight), or the link to sign this host in while
tailscale waits for one; the certificate, until when and for which name, or why there is none and
what mends it; the names of the apps it answers on the tailnet (`apps.dns`). Above them, the
switch above, while the apps are on the tailnet. Under them, the last 50 calls serviceman made to
tailscale as a table card, each with how long it took and what came back, never what it printed;
a call made again with the same answer, as the look every 10 minutes, is counted on its row
("12 times since 9:48 AM") rather than taking a new one. It asks tailscale
when it opens and on **Refresh**, and with no tailscale, outside the image, it says so.

`ports` is the first of them, `3400` unless said (3100 is Loki's); `null` gives none. A new app takes the lowest one
free from it up, past serviceman's own ports, and keeps it: it is written in `app_ports.json` of the
state folder, the same after a restart and after other apps come and go, it follows a rename, and an
app taken out lets it go for the next new one. Each listens where the service port does
(`listen.host`): in the image the tailnet reaches every port of it, and `bin/run` publishes only
3000 and 3001 on this computer ([the image's doors](deploy.md#serviceman-in-a-container-with-tailscale-inside)). One another program
holds is said on the app's card and in the log, and tried again every minute. Beside a
`listen.port` of `0`, the apps' ports are `0` too, whichever is free, kept nowhere.

**On your tailnet, by name,** with no DNS server of your own: with `dns`, serviceman answers the domain's
names on that UDP port, the domain itself and every name under it, each with this host's
tailnet address, and refuses any other name.

```json
"apps": {"domain": "apps.example.com", "dns": 53}
```

The address is what `tailscale ip -4` says, asked until it says one (the image has tailscale), or
`address`, `100.64.0.20`. Then one setting in Tailscale's admin console: **DNS**, **Add
nameserver**, **Custom**, serviceman's tailnet address, **Restrict to domain** `apps.example.com`.
Every device of the tailnet then opens `http://notes.apps.example.com:3000/`, serviceman's own
port, which the tailnet reaches in its container, and the page of cells at
`http://apps.example.com:3000/`; nothing of it is reached from outside the tailnet. **Services**
leads with that link once `dns` is set. A change of `dns` or `address` waits for a restart.

### An app from GitHub

**GitHub**, in the drop card on **Services**, makes an app of a repository whose pages are
ready to open: small games, say, each an HTML page in a folder of its own. Its page,
`/services/new/github`, asks the repository's address, as the browser shows it, a token where the
repository is private, and the app's name,
filled in from the address. serviceman fetches the zip that **Download ZIP** gives there and keeps
its files as those of [an app sent to it](#an-app-sent-to-serviceman), in `apps/<name>`. They are
served as they are: nothing in the repository is built or run, so one with no `.html` file is
refused, and links in it are left out.

The app opens on the repository's `index.html`. A repository with none at its top gets one from
serviceman, a file beside the others: it goes on to the one page there is, or lists them, each by
the name of its folder. All that is under a folder with an `index.html` is one page.

The address of a folder, `https://github.com/you/games/tree/main/arcade`, takes that folder alone,
from that branch. With no token GitHub is asked as anybody may ask it, with no account; a private
repository needs one, made and kept as [an app folder's](#a-new-version-from-github) is.

The address stays in the config:

```json
{
    "name": "games",
    "type": "files",
    "publish": {"host": "games.localhost"},
    "github": "https://github.com/you/games"
}
```

**Update** on the app's card, there in place of **Upload…**, or on its
service's page, takes what is on GitHub now, and it goes in whole, as every new version does. Until
it is pressed the app stays as it is, whatever is pushed. The address is in the service's
**Settings**, on the card **GitHub**, which says whether something newer is there: an app that came as
a folder or a zip is given its repository there, and has the button from then on. The same through the control door, the owner's alone; sent again with the app's own
address, it is **Update**:

    curl -X PUT -d '{"address": "https://github.com/you/games"}' -H "Authorization: Bearer $TOKEN" --unix-socket data/serviceman.sock http://localhost/api/v1/apps/games/github

A private one has its `"token"` beside the `address` the first time.

An app given a `folder` of your own has no **Update**: it would put the repository in that folder's
place.

### A PHP file

One `.php` file dropped on **Services**, `adminer.php` say, is an app that runs on a remote of yours:
a page of its own, `/services/new/php`, asks which remote, one that is online with docker, and its
name; opened again by its address, it asks for the file too. serviceman puts an app folder of its
own in the agent's services folder there, the file and a `bin/run` that serves
it with PHP's own server, every request going to the file, and runs it in `serviceman-php:8.4`:
the official `php:8.4-cli` with the drivers of MySQL and PostgreSQL (`mysqli`, `pdo_mysql`,
`pgsql`, `pdo_pgsql`), made on that remote through its docker the first time a PHP app starts
there, a minute or two. An Adminer's folder holds its login too: given a database in its Data
tab, it opens on it ([Adminer](databases.md#adminer)). The same through the control door, the
owner's alone:

    curl -T adminer.php -H "Authorization: Bearer $TOKEN" --unix-socket data/serviceman.sock "http://localhost/api/v1/apps/adminer/php?remote=laptop&file=adminer.php"

In the config it is a program in that image, an app folder, which takes a new version as every
app folder does:

```json
{
    "name": "adminer",
    "type": "shell",
    "remote": "laptop",
    "image": "serviceman-php:8.4",
    "command": "bin/run",
    "cwd": "/home/user/serviceman-agent/services/adminer",
    "publish": {"host": "adminer.localhost", "port": 8080}
}
```

### A file browser

**File browser**, in the drop card on **Services**, puts serviceman's own File Manager on a remote of yours, as an
app folder of its own, over one folder there. Its page, `/services/new/file-browser`, asks which
remote, which folder, one kept for it or one of that remote
[picked from a list](remotes.md#a-folder-of-a-remote-picked-from-a-list), never one of the
system's own, and its name. It opens on that folder, which it shows as `/` and
never leaves, and is that folder's first row in its **Data** tab, `FILES_DIR`. It is a program run
by node, which the agent runs on, on the first port from 8080 that no program of serviceman's is
given and the remote does not listen on. Whoever opens it can read, change and delete what is in
the folder: put it behind a wall in its **Settings**. The same through the control door, the
owner's alone, `null` for a folder kept for it:

    curl -X PUT -d '{"remote": "laptop", "path": "/srv/photos"}' -H "Authorization: Bearer $TOKEN" --unix-socket data/serviceman.sock http://localhost/api/v1/apps/photos/file-browser

### App boards

A board is a page of apps put together by hand and published on remotes. On each, its agent
answers it on `127.0.0.1` and nowhere else: the board at its name under `.localhost`, each app
on it at its own, `http://apps.localhost:3000/` and `http://notes.localhost:3000/`. Nothing on
the network that remote is on, its tailnet included, reaches the port. A page there is a
secure context, so it has the microphone, the camera and the clipboard with no certificate.

```json
"boards": [
    {"name": "apps", "machines": ["laptop"], "apps": ["notes", "mail"]}
]
```

| Field      | What it is                                                                     |
|------------|--------------------------------------------------------------------------------|
| `name`     | Its name under `.localhost`: lowercase letters, digits and hyphens.            |
| `machines` | The remotes it is published on, by name; none yet is a board on no remote.     |
| `apps`     | Services by name, in the order the board shows them.                           |
| `port`     | Where its agent answers it, on `127.0.0.1`: `3000` unless said.                |

**Boards**, on Home, is where they are made: a table of boards, a row each with its apps,
the remotes it is published on, its address and whether it is published, a draft or on a remote
that is away, and a palette of every app beside it. An app dragged onto a board's row is put on it,
last. A click on the row opens the board's own page, `/boards/<name>`: every app on the left and
the board's on the right, in its order, and under them every remote and the ones it is published
on. One dragged from the left goes in where it is dropped, one pressed goes last; on the right a
drag changes the order, and × or a drag back to the left takes one off. Its name changes there
too, and **Remove…** takes it away. Each change is saved at once. A remote's **Settings** has
them too: its **Boards** card ticks the ones published on it. **Ctrl K** finds a board by its
name, its address or an app's on it. The address is a link, for a browser on one of the board's
remotes. A program reads the list with
`GET /api/v1/boards` and writes it back whole with `PUT /api/v1/boards`, the owner's token alone.

- **Straight to the app.** A request on a board's port is routed by the remote's door table, as
  its door routes one ([A remote that takes the traffic](remotes.md#a-remote-that-takes-the-traffic)):
  a service on that remote is reached there, one on another remote through that remote's
  agent over the tailnet, and an app serviceman serves itself, and the board's page, over the
  remote's link to serviceman, one trip. An app's wall is asked as at any of its addresses.
- **One name, one thing.** On one remote a name under `.localhost` is one board or one app; the
  config refuses two boards or a board and an app that would share one. An app on two boards of
  one remote is the same name.
- **A new app by itself.** One [put on a remote by a call](#an-app-put-on-a-remote-in-one-call) with
  `beside=mail` in its address goes last on every board that has `mail`, in the same write of the
  config, whoever sent it: its token needs no right for that, and reads and writes no board
  otherwise. A board where the app's name is something else's already, on one of its remotes, stays as
  it is, and the app is made all the same: the answer's `boards` names those it is on.
- **Renamed or deleted.** A renamed app keeps its place on every board it is on; a deleted one
  comes off them.
- **An agent older than 1.40** listens on no board's port: update it.

## Load tests

A load test sends [k6](https://k6.io/) at a service: a number of users asking for one address
for a while. The **Load tests** page makes them, runs them and keeps what each run measured; this
is the list it writes. **New test** is in steps, or on one page: **Target**, the service and its
URL; **Load**, the users, the duration and the remote k6 runs on; **Thresholds**, the 95th
percentile and the share of errors; **Review**, with its name. A click on a test opens its own
page, `/load-tests/<name>`: **Run**, **Change**, and its runs, each opening what it measured.

```json
"load_tests": [
    {"name": "whoami", "service": "whoami", "remote": "laptop", "vus": 20, "duration": "30s", "p95_ms": 500, "errors_pct": 1}
]
```

| Field        | What it is                                                                                  |
|--------------|---------------------------------------------------------------------------------------------|
| `name`       | Required. Lowercase letters, digits, `-` and `_`.                                           |
| `service`    | Required. The service it measures; it is woken before the clock starts.                     |
| `remote`     | Required. The remote k6 runs on, as the `grafana/k6` container, removed when it is done.   |
| `url`        | The address asked. Optional: without it, the service's first address on `listen`.           |
| `vus`        | Required. Users asking at once, 1 to 1000; each asks again as soon as it is answered.       |
| `duration`   | Required. How long it runs, `1s` to `1h`.                                                   |
| `p95_ms`     | It passes when 95% of the answers came faster than this. Optional.                          |
| `errors_pct` | It passes when no more than this share of the answers failed. Optional.                     |

A name under `.localhost` is serviceman's own. With serviceman on a tailnet k6 is sent to it
there, so any remote will do; without one the name is the remote's own loopback, and only the
serviceman host reaches it. A public name is asked as it is, from any of them. The last 20 runs of each test are kept in
`data/load_test_runs.json`.
