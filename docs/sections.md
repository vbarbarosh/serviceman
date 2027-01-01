# Sections

What each section of the control page is, how it works and how to use it: a topic for each, in the
order **Home** lists them. The book beside a section's name opens its topic, and **Documentation**,
at the foot of Home's list, has them all.

## Machines

What serviceman runs things on: a laptop, a box at home, a VPS. A small program on each, the agent,
dials serviceman and does what it is told. The config calls a machine a remote, under `remotes`.

![The agent of each machine dials out to serviceman, so no machine opens a port. Orders, files and numbers ride that one link both ways.](img/sections/remotes.svg)

### How it works

- The agent dials out, so the machine opens no port, needs no public address and holds no key of
  yours.
- Orders, logs, files and terminals all ride that one link. A file or a folder copied from one
  machine to another in **Files** goes straight between the two where they reach each other.
- When the link drops, everything on the machine goes on running. The agent dials again after a
  second, then less and less often, down to once in 30 seconds, and what runs is taken over as it is.

### Add one

1. Press **Machine** and give it a name. That makes its token.
2. Copy the lines shown and run them on the machine. The page says when it is connected.
3. **Add service**, or leave that for later.

### Good to know

- One token is for one machine. Keep it as you keep an ssh key.
- Mounts, shared folders, encrypted volumes and a restart from here need the agent's root half:
  `sudo bin/install-root` in the agent's folder, once.
- **Updates** says what apt has waiting on each machine and installs it on all you tick.
- A machine's **Settings** has **Icon**: a server, a laptop or a home computer, its icon on
  every page.
- A restart of the agent touches nothing it started.

### Read more

- In full: [Machines](remotes.md), [Its updates](remotes.md#its-updates),
  [When something is wrong](remotes.md#when-something-is-wrong).
- See also: [Domains](#domains), [Health](#health), [Security](#security).

## Services

A service is one thing that answers at an address: a docker image, a program, a folder of files, or
something that runs already. It starts when somebody asks for its address and stops when nobody
does, so a machine carries only what is used now. The page shows each as a card that opens it, or
all of them as a table, and a page of yours is online once you drop it there.

![A sleeping service takes no CPU and no memory. The first request starts it, a page says so until it answers, and it sleeps again once nobody has asked for a while.](img/sections/services.svg)

### How it works

- The first request starts the service and is answered as soon as it is up. Requests that arrive
  together start it once, and a websocket wakes it too.
- Under 2.5 seconds nobody notices the start. Above that a browser gets a waiting page, which turns
  into the real one by itself.
- Ten minutes after its last request it is stopped, unless its settings say another time. A
  container is stopped, not removed.
- What runs already when serviceman starts is taken over, not started twice.
- Every minute one that runs is asked the way a visitor asks it. With no answer it is red on every
  page, and so is one whose machine is away; its own page says why, and what to do.

### Make one

1. Press **New service** and pick what it is.
2. Say its image, its folder or its command, and the machine it runs on.
3. Give it an address. The form says who may open it there.
4. **Review** shows all of it before anything is made. **Create** makes it.

### Put a page online

![A page dropped here is served by serviceman, and a .php file is run by a machine you pick. Both answer at an address of their own at once.](img/sections/apps.svg)

- Drop it on the card at the top, or click the card and pick it. A `.zip` with `index.html` at its
  top, a folder or one `.html` page is served by serviceman itself. Nothing runs, so it answers at
  once.
- One `.php` file runs in a PHP container on a machine you pick.
- It is named after the file, and its name becomes its address: `My Notes.zip` answers at
  `my-notes.localhost` on the computer serviceman runs on, and at `my-notes.apps.example.com` too
  once the config has a domain for apps. The card answers with the link that opens it.
- **GitHub** does the same with a repository that has pages ready to open, a private one with a
  token. **Socket** adds a program that listens on a socket file, and **File browser**
  opens a folder of a machine.
- A new version goes on the page's own card: drop it there, or press **Upload…**. It is swapped
  in whole, so a visitor meets the old one or the new one. An app folder keeps its `data/`, and one
  whose new version does not start is back on the old one by itself.
- One from GitHub has **Update** there instead: it takes what is in the repository now. Its own page
  has the same button. An app folder has **Update** on its page once a newer commit is
  there; the card **GitHub** of its **Settings** gives it a repository.

### Good to know

- **Details**, on a card, opens the service's own page: how it stands, its logs, its settings, its
  files and its data. In the **Table** a click on its row does.
- Every service has **Logs**. A program's and an image's are the lines it prints, from Logline. A page,
  a folder of files and something that runs already print none here, so theirs are the visits: who
  asked for what, how it was answered, and what was not found.
- The machine a service is on stands on its card, in its row and under its name on its page, where a
  click opens that machine. A page or a folder of files is on the machine serviceman itself runs on:
  serviceman keeps it there and serves it.
- A change to what a service runs waits for its next start: **Save**, or **Save and restart** to have
  it now.
- After **Stop**, a service that starts on demand still wakes at its next visit. One that is always
  up stays stopped until you press **Start**: neither a **Save** nor its machine coming back starts it.
- After two failed starts in a row serviceman stops trying and says why. **Start**, a change to its
  settings, or its machine coming back lets it try again.
- **Settings**, at the top, has what holds for every app, which is a page, an app folder or a program
  on a socket: the wall in front of them all, their ports on your tailnet, and the address of a page
  that lists them, to keep open in a browser.
- A script or a coding agent sends an app with one call and a token.
- **Remove…** takes a service out of serviceman. A container goes on running. A program stops, and
  if serviceman made its folder, for an install line, that folder is deleted with everything in it:
  the page says so and asks. What it keeps in **Storage** stays. While its machine is offline,
  nothing is stopped or deleted there: for that, remove it once the machine is back.

### Read more

- In full: [A service](config.md#a-service), [Policy](config.md#policy),
  [What a request meets](overview.md#what-a-request-meets),
  [An app sent to serviceman](config.md#an-app-sent-to-serviceman),
  [An app from GitHub](config.md#an-app-from-github),
  [A new version from GitHub](config.md#a-new-version-from-github),
  [A PHP file](config.md#a-php-file), [Apps from a coding agent](mcp.md).
- See also: [Addresses](#addresses), [Authwall](#authwall), [Boards](#boards), [Storage](#storage),
  [Secrets](#secrets), [Tokens](#tokens).

## Databases

A database for an app at a click: PostgreSQL, MySQL, MongoDB or CouchDB, in docker on a machine of
yours, empty or filled with a sample.

![On one machine, an app reaches its database as a user of its own; the server is a container and keeps its data in a volume. Nothing outside the machine reaches it until you say so.](img/sections/databases.svg)

### How it works

- A new database goes into a server of its engine that is up on that machine. With none there, one is
  brought up first. A sample gets a server of its own.
- Each database has a user of its own, with rights on that database alone and a password serviceman
  makes.
- An app given a database finds it in `DATABASE_URL` at its next start. A MongoDB is in
  `MONGODB_URL`, a CouchDB in `COUCHDB_URL`.
- The server is always up. Its port is on the machine's own `127.0.0.1`, so nothing outside reaches
  it.

### Make one

1. Press **Database** and pick the engine, and what it starts with.
2. Pick the machine, then the apps that get it, or none yet.
3. **Review** shows all of it. **Create** says each step as it takes it.

### Good to know

- **Browse** opens the data. **App**, under **Used by**, hands it to one more app.
- Under **Access**, **Machine** brings the database to another machine, where it answers on
  `127.0.0.1`. A MongoDB alone may be opened to the internet too, by **Public**.
- Passwords stay in `data/databases.json`, never in the config. **Copy URL** copies an address with
  the password in it.
- **Delete…** at the foot of a database takes that one alone. Under it, its server has a
  **Delete…** of its own, which takes every database in it. Each asks for the name of what goes. No
  backup of it is kept.
- A SQLite file is opened from a machine's **Files**, to read.

### Read more

- In full: [Databases](databases.md), [Data](../modules/data_browser/README.md).
- See also: [Services](#services), [Forwards](#forwards), [Storage](#storage).

## Boards

A page with the apps you pick, on the machine you sit at. Its agent answers there, at
`apps.localhost:3000`, and a browser trusts that address as its own computer: the microphone, the
camera and the clipboard work with no certificate.

![Your browser asks the agent of its own machine, on 127.0.0.1 alone. The agent goes straight to the app: on this machine, or over the tailnet to the agent of another.](img/sections/boards.svg)

### How it works

- The agent listens on `127.0.0.1` alone. Nobody else on the network reaches the board.
- Each app has an address there, `notes.localhost:3000`, wherever it runs. The agent goes straight to
  it, over the tailnet when it is on another machine.
- An app behind a wall asks its wall there as well.

### Make one

1. Press **New board**. It is made at once, and its page opens.
2. Drag apps from **All apps** to **Board**, or press the **+** of one to put it last. Drag them there
   to change the order.
3. In the same way put each machine it is for under **Published on**; or tick it under **Boards** in
   that machine's **Settings**.
4. On that machine press its address in the list, or open it there: `http://apps.localhost:3000/`.
   Its **Name** is that address, and may be changed.

### Good to know

- Each change is saved at once. A board on no machine is a draft.
- Its address opens in a browser of the machines it is published on, and nowhere else: each of them
  has its own.
- It needs agent 1.40 or newer on that machine.
- **Remove…** takes the board away from every machine it is on. The apps stay.

### Read more

- In full: [App boards](config.md#app-boards).
- See also: [Services](#services), [Machines](#machines).

## Storage

What services keep, and the machine each folder is on. A container is made again at every change of
its settings; what it wrote into a kept folder stays.

![A folder inside the container and a folder of the machine are the same files. The container is made again; the folder stays.](img/sections/storage.svg)

### How it works

- A service names the folder it keeps by its path inside, `/app/data` say. serviceman keeps it on the
  machine, in the agent's own folder, under `data/` and the service's name.
- What it writes anywhere else goes when the container is made again. A program that names no image
  runs in no container: its files stay in its folder, which its Settings names.
- A service that keeps something runs on one machine, named: its folder does not travel.

### Keep a folder

1. Open the service, then its **Settings**.
2. On the card **Storage and secrets** press + **path** and type the path inside it.
3. Press **Save and restart**.

### Encrypted volumes

- A volume is one file on a machine's disk, opened at a folder there. A stolen disk shows random
  bytes and a size.
- **New volume** makes one: its machine, its name and folder, its size and passphrase.
- It takes only the room that is written to it, grows later with **Grow**, and copies in the files the
  folder has. The unencrypted copy stays beside it until you delete it.
- After a reboot it is closed: **Open…** asks for the passphrase again. serviceman keeps it nowhere,
  so without it the volume stays closed for good.

### Read more

- In full: [Storage](config.md#storage),
  [Its encrypted volumes](remotes.md#its-encrypted-volumes),
  [Volumes](../modules/volumes/README.md).
- See also: [Shared folders](#shared-folders), [Mounts](#mounts).

## Shared folders

One folder on several machines, at a path of each one's own. A file written on one is there when
another opens it.

![The home of the folders is one machine: Redis keeps the names, Garage keeps the bytes. Each machine mounts the folder at its own path, and encrypts the bytes before they leave it.](img/sections/shared-folders.svg)

### How it works

- The folders live on one machine, their home. Two containers there keep them: Redis the names and
  sizes, Garage the bytes.
- Each machine encrypts the bytes before they leave it. The names and sizes are not encrypted.
- A machine that reboots mounts its folders again by itself.

### Make one

1. The first time, under **Set up storage**, pick a machine with docker, the agent's root half and a
   tailnet address, and press **Set up**. It takes a few minutes.
2. Press **New shared folder**: its name, the first machine and the path there. After **Review**,
   **Create** makes it.
3. **Mount…** puts it on one more, to read and write, or to read only.

### Good to know

- The home holds the only copy: the files are as safe as its disk.
- While the home is away the folders mounted already go on, and no new one is made.
- A machine that is offline sees an empty folder.
- A database does not go in it. It wants a disk of its own.
- **Delete…** works once no machine mounts the folder. Its files stay in the trash for a day.

### Read more

- In full: [Shared folders](shared-folders.md).
- See also: [Mounts](#mounts), [Storage](#storage).

## Mounts

A folder of one machine, seen on another: the laptop's pictures at a path of a VPS. The files stay
where they are.

![The laptop's folder shows up on vps1 at a path of its own. The two agents talk to each other, with no ssh and no key, and vps1 sees that folder and nothing else.](img/sections/mounts.svg)

### How it works

- The two agents talk straight to each other over the tailnet, with no ssh and no key.
- When they cannot reach each other it goes through serviceman, slower. The row says which way it
  goes, and why.
- The far machine sees that folder and nothing outside it, to read only or to read and write.

### Make one

1. Press **New mount**.
2. **From** is the machine the folder is on, and the folder.
3. **To** is the machine that sees it, the path there, and the mode.
4. **Review** shows all of it, and **Mount** makes it.

### Good to know

- The folder may be serviceman's own `data/` too: under **From**, pick **serviceman host**.
- The machine that mounts needs the agent's root half. sshfs is installed there when it is missing.
- The path there must be empty, or not there yet.
- While the machine with the files is away, the folder answers nothing.
- root over there reads all that the mount shows: mount the part that is needed, not the whole.
- **Disable** takes a mount off and keeps it written down, **Enable** mounts it again. **Remove…**
  takes it away. The files stay where they are.

### Read more

- In full: [Mounts](mounts.md).
- See also: [Shared folders](#shared-folders), one folder on many machines, and
  [Forwards](#forwards), the same for a port.

## Forwards

A port or a socket file of one machine, brought to another, as `ssh -L` brings one: a log server on a
VPS answers at `127.0.0.1` on your laptop.

![A program on the laptop opens 127.0.0.1:3100. The laptop's agent listens there and hands the connection to the agent of vps1, which joins it to Loki.](img/sections/forwards.svg)

### How it works

- The agent of one machine listens, on a port of its `127.0.0.1` or on a socket file only its own user
  may open.
- Each connection goes straight to the agent of the other machine, over the tailnet, and on to the
  service there. There is no ssh and no key.
- When the two cannot reach each other it goes through serviceman, and the row says so.

### Make one

1. Press **New forward**.
2. **From** is where the service is: the machine, and its port or socket file.
3. **To** is where it shows up: the machine, and the port or socket file there.
4. **Review** shows all of it, and **Add** makes it.

### Good to know

- Both ends may be one machine: that gives an app of yours a `localhost` address there. Its agent
  joins the two itself, and nothing goes through serviceman.
- serviceman itself may be where it shows up, with no agent: pick **serviceman host**. In docker, a port
  there is inside serviceman's container, and a socket file in `data/` is what the computer sees.
- While a link is down it goes on listening, and closes each connection at once.
- **Disable** stops it and keeps it written down. **Enable** brings it back.

### Read more

- In full:
  [A port or a socket from one machine to another](remotes.md#a-port-or-a-socket-from-one-machine-to-another).
- See also: [Mounts](#mounts), [Databases](#databases).

## Addresses

Every address in one list: what it opens, where it is set, who can open it, and whether it works.

![The exact name wins first, then the longest path, and the star takes what is left.](img/sections/addresses.svg)

### How it works

- A request brings a name and a path. The exact name wins over `*.example.com`, and the longest path
  wins over a shorter one.
- Who can open a name depends on the name. One under `.localhost` opens on the computer serviceman
  runs on alone, one on your tailnet on your devices, and any other for everyone its DNS lets in.
- While the page is open each address is tried again every 30 seconds. Red is one that does not open,
  with the reason under it, and orange is one that serviceman cannot tell.

### Use it

- **Settings** opens the place where the address is written: a service's settings, a domain or the
  config.
- **Auth** says the wall in front of it. A domain's page changes it.
- The chips leave the ones that need a look: **Unreachable**, **With auth**.
- **Domains** opens the names machines answer.

### Read more

- In full: [Addresses](overview.md#addresses),
  [Addresses with a path](config.md#addresses-with-a-path).
- See also: [Domains](#domains), [Authwall](#authwall), [Tailscale](#tailscale).

## Domains

The names machines with a public address answer for your services. Each goes through the machine's
door: its web server hands each request
to the agent beside it, and the agent carries it to the service, there or on another machine.

![A visitor reaches vps1, where nginx hands the request to the door. The door carries it to a service there, or over the tailnet to another machine. serviceman writes the door's table and is in none of the traffic.](img/sections/doors.svg)

### How it works

- For each name, the door asks the wall in front of it, wakes the service when it sleeps, and carries
  the request straight to it.
- serviceman writes the table of names and is in none of the traffic. With serviceman down, the doors
  go on answering for what runs on the machines.
- A machine has no door until one is asked for, and it answers the names it was given and no other.
  The control page is never one of them.

### Open a machine's door

1. In the agent's folder on that machine, add this line to `env`, then run `bin/restart`:

       SERVICEMAN_HTTP_SOCKET_MODE=0660

2. The door is the file `http.sock` beside the agent. Put the web server's user in that file's group
   and point the server at the file, with the `Host` header kept as it came: the door goes by that
   name. [The lines for nginx](remotes.md#a-machine-that-takes-the-traffic) are there to copy.
3. Point the name's DNS at the machine.
4. Press **New domain**: the name and the machine, the service that answers it, the wall in front.

### Good to know

- The mode is who may knock. `0660` lets the group in, and `0600` nobody but the agent's own user.
- `*.example.com` stands for every name under it. Answered **By hostname**, each of them goes to the app
  whose own address it is: one rule for every app.
- **Auth** is a wall. A wall that cannot be asked lets nobody through.
- **Disable** keeps a name and stops answering it. **Enable** brings it back.
- **Machines**, at the foot of the page, says whether each one's door is open and holds the latest
  table. An agent from before doors routed by themselves sends each request to serviceman: with it
  down, those requests fail.

### Read more

- In full: [A machine that takes the traffic](remotes.md#a-machine-that-takes-the-traffic),
  [A wall in front of a name](remotes.md#a-wall-in-front-of-a-name).
- See also: [Addresses](#addresses), [Authwall](#authwall).

## Tailscale

serviceman as a machine of your own tailnet: your phone and your laptop open it and its apps from
anywhere, and nobody else does.

![Your phone and laptop reach serviceman by its name on the tailnet, and each app at a port of its own.](img/sections/tailscale.svg)

### How it works

- Tailscale runs inside serviceman's docker image, so the machine under it needs none.
- serviceman has one name on the tailnet, `serviceman.tail1234.ts.net`, and each app a port of its own
  there: 3400, 3401 and so on.
- It is a way in, and a proxy is the way out: serviceman reaches Logline through it.

### Set it up

1. Open the sign-in link the page shows, or give the image a key in `TS_AUTHKEY` before it starts.
2. The page then says serviceman's name and address there, and how its certificate stands.
3. Every app has its port at once. **Settings**, on Services, switches them all off, and on again.

### Good to know

- **Tailscale calls** lists what serviceman asked it, how long it took and what came back.
- A name under `.localhost` never answers on the tailnet.
- Until HTTPS is turned on for the tailnet, the apps' links there are http, and a page has no
  microphone, camera or clipboard. serviceman looks again every 10 minutes, with no restart.
- Outside the docker image the page has nothing to show.

### Read more

- In full:
  [serviceman in a container, with tailscale inside](deploy.md#serviceman-in-a-container-with-tailscale-inside).
- See also: [Addresses](#addresses), [Services](#services).

## Authwall

A sign-in page in front of an app that has none, with its own list of who may pass. The app is not
changed.

![The door asks the wall about each visitor. Yes goes on to the app with who it is, no goes to the sign-in page and back, and a wall that does not answer lets nobody through.](img/sections/authwall.svg)

### How it works

- Before anything of the app is touched, the wall is asked whether this visitor may pass.
- On a yes the app gets the request with the visitor's name in `X-Auth-User`. On a no the visitor
  signs in, on the address they typed, and comes back to the page they asked for.
- A wall that does not answer lets nobody through.

### Put an app behind one

1. Press **New authwall**: the team it is for, then its first user, or none yet. **Create** makes it,
   as a copy of the service `authwall`.
2. In the app's **Settings**, on its page, pick the wall under **Auth**, on the card
   **Addresses**, and press **Save**.
3. For a domain alone, pick it on the domain's page, under **Auth**.

### Good to know

- One wall stands in front of as many apps as you like, and each team may have its own.
- A copy has an address, a secret and users of its own. With no first user nobody can sign in until
  one signs up.
- Who may pass is the wall's own business: serviceman only asks it.
- The table says what each wall is used by, and whether it runs.

### Read more

- In full: [Behind a wall at every address](config.md#behind-a-wall-at-every-address),
  [A wall per team](config.md#a-wall-per-team),
  [A wall in front of a name](remotes.md#a-wall-in-front-of-a-name).
- See also: [Services](#services), [Domains](#domains), [Addresses](#addresses).

## Secrets

Passwords and keys your programs need, written down once and given by name. A value is never in the
config, and one kept here never comes back to the page.

![A value in the library is copied to each service it is given to. The program asks for it by name.](img/sections/secrets.svg)

### How it works

- This page is a library. A value given to a service is copied to it, and the copy is that service's
  own.
- A secret made on a service's own page is private to it. Two services may both hold a `token`, and
  they are not the same one.
- At each start a service's secrets are put on its machine, for the agent's user alone.

### Add one

1. Press **New secret** and give its name and its value.
2. Tick the services it is given to, or none yet. **Create** keeps it.
3. The program asks for it by name:

       secrets credentials

### Good to know

- The values are in `data/secrets.json`, which only its owner may read.
- The variables a call gave an app are there too, listed as **env**: the program has them in its
  environment, and a new value is typed on the service's page.
- The `secrets` command is there only for a program that has a secret. A docker image reads no
  secrets: give it a variable in its **Settings**.
- A new value in the library changes no copy: give it to the services again. The next start of each
  has it.
- **Delete…** takes it out of the library. The copies services hold stay theirs.
- The token for GitHub is there too. Without it no new version comes from a private repository.

### Read more

- In full: [Secrets](config.md#secrets), [The variables of an app](config.md#the-variables-of-an-app).
- See also: [Services](#services), [Tokens](#tokens).

## Tokens

A token lets a program use serviceman in your place, with less than you can do: the machines you
name, the rights you give, and nothing else.

![An agent asks with its token. serviceman looks whether the machine and the right are the token's: both, and it is done; else it is refused and nothing is touched.](img/sections/tokens.svg)

### How it works

- The program sends its token with every request, as `Authorization: Bearer <token>`.
- A request passes when the machine is one of the token's and the right is one it has. Anything else
  is refused.
- Every use is kept in the token's history, the refused ones too: when, the command, the answer, how
  long it took and where it came from.
- No token reaches a secret, another machine or the config, but for the forwards and the apps its
  rights let it write.

### Make one

1. Press **New token** and say who it is for. That label is in the log at each use.
2. **Rights**: press a level in each section it is to use, and read beside it what it may then do. For an
   agent that puts up its own apps, **Create** in **Apps**. Files and sandboxed terminals ask for
   their folders.
3. **Machines**: tick them.
4. **Review**, then **Create**. Copy it now: it is shown once, and only its hash is kept.

### Good to know

- **Write** in **Terminals** is a whole shell on each of those machines. Keep such a token as you keep
  an ssh key.
- **Sandboxed** in **Terminals** is a shell that sees the folders you name and the machine's programs,
  and nothing else of it. The form says at once whether each machine is ready for it. The internet and
  `~/ai-box/bin/run`, for coding agents in boxes on those folders, are ticks of their own.
- A click on its row opens its page: what it may do, and its **History**, a bar a day and a row a
  use. A click on a use says all there is of it.
- What it may do and where is changed on its page, in place: a bar at the foot says what is changed,
  and **Save** saves all of it. The token itself stays the same.
- **Rotate…** gives it a new value, and the old one is refused at once. **Revoke…** ends it, and its
  history stays under **Revoked** for 90 days.
- Your own token, the owner's, may do everything. `bin/owner-token` prints it. If it leaks, delete
  `data/owner.token` and restart serviceman: a new one is made.

### Read more

- In full: [A token for every caller](deploy.md#a-token-for-every-caller),
  [A fenced terminal](deploy.md#a-fenced-terminal),
  [What each token did](deploy.md#what-each-token-did),
  [The control API](deploy.md#the-control-api), [Apps from a coding agent](mcp.md).
- See also: [Secrets](#secrets), [Machines](#machines).

## Health

What is wrong now, and what mends it. With nothing wrong, there is nothing here to read.

![serviceman looks at the machines, services, logs and forwards every minute. What is wrong twice in a row gets a card here and a red bar on top of every page.](img/sections/health.svg)

### How it works

- Every minute serviceman looks at each machine, each service as a visitor would ask it, each
  machine's logs on their way to Logline, and each forward.
- A service serviceman stopped trying to start is a problem too, with the reason of its last try.
- A problem shows once it is seen twice in a row, so a short blink is not one. It goes by itself once
  it is mended.

### Mend one

1. A card says where the problem is, since when, and why.
2. Its button does what helps, or opens the page that does: **Restart…** for a machine that waits for
   one, **Upgrade…** for an old agent, **Open** for the rest.
3. **Check** looks again at once.

### Good to know

- A red bar on top of every page says there is a problem. Its × hides it until there is a new one.
- Nothing is sent to you: the page and the bar are the only place that says so.
- The tiles count what is well: **Machines**, **Services**, **Logs**, **Forwards**. A press on one
  leaves its checks alone.

### Read more

- In full: [When something is wrong](remotes.md#when-something-is-wrong),
  [Problems, in the log](logs.md#problems).
- See also: [Security](#security), [Machines](#machines), [Logline](#logline).

## Security

How each machine stands towards the internet: what it leaves open, how ssh lets people in, and
whether it is up to date.

![serviceman knocks on the machine's ports from outside, and the machine's agent reads its firewall, ssh, updates, release and known holes. Each check is to mend, to look at, or fine.](img/sections/security.svg)

### How it works

- serviceman knocks on every tcp port a machine listens on, from outside. A port that answers is open,
  whatever the firewall there says.
- The machine's agent reads the rest: the firewall, ssh's settings, the updates waiting, how long the
  release is supported, and the critical vulnerabilities on Ubuntu's own list.
- Each machine is looked over once an hour, when it connects, and on **Check**.

### Mend one

1. Red is to mend, orange is to look at. The chips **Critical** and **Warnings** leave those alone.
2. A click on a row says what stands behind each check.
3. **Disable passwords** closes ssh to passwords, and **Enable** lets security updates install
   themselves. The other checks open the tab that mends them.

### Good to know

- Those two buttons need the agent's root half. Without it the check says how to do it by hand.
- **Disable passwords** writes one file of ssh's own settings, has `sshd -t` check it, and reloads ssh;
  refused there, the file is taken out again. Keys go on working, so have one on the machine first.
- **Enable** installs `unattended-upgrades` and switches it on, for security updates alone.
- A machine that is away keeps its last look, faded.
- The machine serviceman runs on is not knocked: a knock from there does not come from outside.

### Read more

- In full: [Its security](remotes.md#its-security),
  [Its ports and its firewall](remotes.md#its-ports-and-its-firewall),
  [Its vulnerabilities](remotes.md#its-vulnerabilities).
- See also: [Health](#health), [Machines](#machines).

## Logline

The logs of every machine in one place, to search and to keep, a machine that is gone included.

![Each machine keeps the lines of its containers and folders on its own disk until Logline takes them. The viewer reads them there.](img/sections/logline.svg)

### How it works

- A machine's agent follows all its containers, and the folders you add, and writes their lines to its
  own disk first.
- It sends them every ten seconds, or every thousand lines. A line leaves the machine only once
  Logline has it.
- While Logline is away the lines wait on the machine, up to 1 GB or a tenth of its disk.

### Set it up

1. Start Logline once by hand on one of your machines: it is a compose project of its own.
2. Press **Set up**: its address, its admin token, and its viewer.
3. Press **On** on the **Logs** tab of each machine.
4. **Open Logline ↗** shows the lines.

### Good to know

- Lines from before a machine was switched on, or written while it is off, are not sent.
- A container labelled `logline=off` is left alone.
- **Disk usage** says what each day takes, and **Delete older than** drops the days before.
- **Disconnect…** stops every machine from sending until Logline is set again. The lines written
  meanwhile are never sent; what Logline has stays.

### Read more

- In full: [Logline, in the config](config.md#logline), [The log](logs.md).
- See also: [Health](#health), [Machines](#machines).

## Load tests

Many visitors at once, to see how a service holds: how fast it answers, and how often it fails.

![k6 on a machine sends users at a service, which is woken first. The test passes when most answers are fast enough and few fail.](img/sections/load-tests.svg)

### How it works

- [k6](https://k6.io/) runs once, as a container on the machine you pick, and is removed afterwards.
- A sleeping service is woken first, so its start does not count as a slow answer.
- Each user asks again as soon as it is answered, until the time is over.

### Run one

1. Press **New test**. **Target** is the service and its URL; left empty, the service's own.
2. **Load**: how many users, for how long, and the machine they come from.
3. **Thresholds**: **p95**, the time 95% of the answers must come within, and how many may fail.
4. **Review** gives it a name, and **Create** keeps it. **Run** starts it, and **Stop** ends it
   early.

### Good to know

- The last 20 runs of each test are kept, each with what it measured.
- A name under `.localhost` is reached from any machine with serviceman on a tailnet, else only
  from the one serviceman runs on.
- Start small: a test is real traffic for the service and for its machine.

### Read more

- In full: [Load tests](config.md#load-tests).
- See also: [Services](#services), [Machines](#machines).

## Map

How everything hangs together: each address, the service that answers it, the machine that runs it,
and where that machine sends its logs.

![Lines join addresses to services, services to machines and machines to Logline. A solid line is where a service runs now, a dashed one where it may.](img/sections/map.svg)

### How it works

- It is drawn from what is set and what runs now, so it is never out of date.
- A solid line is where a service runs now. A dashed one is where it may run.
- A red dot is something that failed, or a machine that is away.

### Use it

- Point at anything to light up what it is joined to: what a machine carries, or what one address
  depends on.
- Click anything to open its page.
- On a phone the columns stand one under the other, without the lines.

### Read more

- In full: [The control page](overview.md#the-control-page).
- See also: [Addresses](#addresses), [Services](#services).

## Config

`serviceman.json` is the one file that holds what is set here. Every form writes it, and this page
opens it to edit by hand.

![Every form and this editor write the same file, serviceman.json. It is checked, then applied at once, and what did not change goes on running.](img/sections/config.svg)

### How it works

- A save is checked first. A file with a mistake in it is not saved, and the page says what is wrong.
- What is saved is applied at once. A service that did not change goes on running, and one taken out
  is no longer served.
- Only `listen` and `control` wait for a restart of serviceman.

### Edit it

1. Change the text. Beside its name stands **unsaved**.
2. **Check** says whether it is right, and saves nothing.
3. **Save** writes it. **Reload** throws your changes away and reads the file.

### Good to know

- Tokens are shown as dots. Dots left as they are keep the token; type over them to change it.
- When the file changed on the disk meanwhile, the save is refused, so nothing is lost.
- Passwords and secrets are never in it: they have files of their own in `data/`.

### Read more

- In full: [Config](config.md),
  [Edit from the control page](config.md#edit-from-the-control-page).
- See also: [Services](#services), [Secrets](#secrets).
