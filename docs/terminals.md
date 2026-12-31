# Terminals from another program

The terminals of a machine's Shell tab are plain shells kept running on that machine: a small
holder process the agent starts owns each one, and outlives the page, serviceman and the agent
itself. Whoever joins is handed the screen as it stands and up to 1000 lines above it, so the
terminal that draws it shows what the program shows and scrolls back through it. There is no
tmux: no status bar, no modes.

That screen is kept by the machine's keeper, one process beside the holders
(`node serviceman-agent.js --term-keeper`), started with the first terminal and outliving the
agent as the holders do: each holder sends it every byte its shell prints and every size it
takes, and it draws them in a terminal of its own with no window, so a program that draws by
moves (an inline one, Claude Code's classic screen) comes out as it is. It takes about 60 MB, and
about 10 MB a terminal for its screen and its 1000 lines, and ends a minute after the last
terminal. Without it (a terminal started by an agent before it, or a keeper that ended), a join
is handed the last megabyte the shell printed, as printed: drawn at the sizes it had then and
cut mid-drawing, such a program's screen comes out garbled until it draws itself again.

Any program on the machine serviceman runs on can list them, join one, type into it and leave
it running, through the same doors the page uses. A working client is in
[demos/terminal-client](../demos/terminal-client): copy its files into your program,
terminals_list.js, terminal_connect.js and terminal_call.js (create, signal, end).

## The two doors

Both are on the control port, `http://127.0.0.1:8081` unless `control.port` says otherwise.

**List:** `GET /api/v1/remotes/<remote>/terminals`

    {"items": [
        {"name": "work", "created_at": 1791415022399, "attached": 1,
         "command": "socat -,raw,echo=0 UNIX-CONNECT:/home/user/serviceman-agent/terminals/work.sock"}
    ]}

`attached` counts who has it open now, from anywhere. `command` is the line that joins it by
hand, over ssh: the holder's socket carries the terminal as it is.

`cwd` is the folder the terminal's shell is in now; it follows every `cd`. `cols` and `rows` are the
size it has now; one started by an agent from before them has neither.

`fence` is null, or for [a fenced terminal](deploy.md#a-fenced-terminal) what it sees, `{token, folders,
internet, ai_box}`, the token by its id. The owner is told the token's label too, `opened_with`.

**Create:** `POST /api/v1/remotes/<remote>/terminals` with `{name, cols, rows, env, cwd}` (all
optional) makes a terminal without joining it, the lowest free number when no name is given, and
answers `{name, created}`; `created` is false when it was running already, and it keeps the
variables and the folder it was made with.

- `env`: variables for its shell, `{"API_URL": "https://example.com"}`, over those the shell gets
  anyway (the agent's own, and `TERM=xterm-256color`). A name is letters, digits and `_`, a value
  text. They are in the shell's environment, which programs of the same user can read: right for
  settings, weaker for a secret.
- `cwd`: the folder it starts in, absolute or under the home folder; the home folder when it is
  not given. A folder that is not there is refused.
- For an agent from before them, serviceman refuses both, rather than have the terminal made
  without them.

**Signal:** `POST /api/v1/remotes/<remote>/terminals/<name>/signal` with `{signal, to}` sends one
of `SIGHUP SIGINT SIGQUIT SIGTERM SIGKILL SIGUSR1 SIGUSR2 SIGSTOP SIGCONT SIGWINCH`: to the shell
(`to: "shell"`, the default; SIGKILL or SIGHUP there ends the terminal), or to what runs in it in
front (`to: "foreground"`; SIGINT there is Ctrl-C, SIGWINCH tells a full-screen program to draw
itself again), or to every process of its session (`to: "session"`): each process group whose
session the shell leads, the jobs it left in the background too, even when the shell itself is
gone. It answers the groups it reached, `{"pgids": […]}`; an agent before 1.28.0 refuses it.

**End:** `POST /api/v1/remotes/<remote>/terminals/<name>/end` hangs the shell up, as closing a
terminal window does; whoever has it open sees it close. What runs in it ends with it, in front of
the shell or in the background, unless it was started with `nohup`. Typing `exit` in it ends it
too, and leaves the jobs of the background running, without the terminal. A holder from an agent
before 1.27.3, its shell gone and a job still holding the terminal on, is ended outright.

`{"idle": true}` ends the terminal only while nothing would end with it. Else it is left as it is,
and what runs is named as it was typed, the program in front first: `{"ended": false, "running":
["node count.js"]}`. The × of the page ends a terminal so, and asks you before it ends more. An
agent from before `idle` refuses it.

**Join:** `POST /api/v1/remotes/<remote>/terminals/<name>/join` answers a stream that goes
both ways, `{"stream": "s_…", "url": "/api/v1/streams/s_…"}`; open a websocket at that `url`,
with the same token, within a minute. A stream is joined once: ask again to join again. The
older door, a websocket on `/api/v1/shell?remote=<remote>&term=<name>`, joins the same way and
stays. Either takes a size on its URL, `&cols=120&rows=40` (whole numbers from 1 to 4096): a new
terminal starts at it, a running one takes it. Without one a running terminal keeps its own size
until the joiner sends a resize, so a short join (a read, a line typed) does not draw it again at
80×24 and back; a new one starts at 80×24.

- A name that is not running is made. Names are letters, digits, `-` and `_`.
- The first message is text, json: `{"type": "note", "text": "the terminal work on laptop: …", "ok": true}`.
- Every message after it is binary: the terminal's bytes, escapes and all, for xterm.js or a
  real tty to draw. The first of them is the screen as it stands with the lines above it, so a
  terminal joined again shows what it printed before, and scrolls back through it.
- Read what comes. The terminal waits for no reader: its program prints on and the others
  joined to it read on, whatever one reader does. A reader that reads slower than the terminal
  prints is kept up to a megabyte behind, with nothing dropped; one further behind is let go,
  a page left open on a laptop asleep too: it is sent no more, and its socket closes once it
  has read what was on the way. Join again and the first bytes are the screen as it stands. The Shell tab does so by itself. What a reader types is taken until its socket
  closes, so a Ctrl-C from one that is behind still stops the program.
- A terminal keeps the holder it was started with until its shell ends, whatever its agent is
  updated to meanwhile. In one started by an agent before 1.33.15 a reader that stops reading
  and stays holds the terminal, for everyone joined to it, until it reads again or its socket
  closes; serviceman cuts the socket of a reader that takes nothing at all for 20 seconds. To
  be rid of that wait, end the terminal and open a new one.
- Send text messages, json: `{"type": "input", "data": "ls\r"}` types (Enter is `\r`), and
  `{"type": "resize", "cols": 120, "rows": 40}` sets the size: the first one is what a join
  with no size on its URL needs to send, and until it does the terminal keeps its own. A message that is not one of these, input that is not text, or a
  size no terminal has (whole numbers from 1 to 4096) is dropped.
- Closing the socket leaves the terminal running. It ends when its shell ends (someone types
  `exit` in it, or ends it as above), however many jobs the shell left holding the terminal
  on, and then the socket closes from the far end.

## Who may connect

The control page answers only the machine it runs on: a program there connects; one on another
machine is refused (`control.exposed` opens it, behind a wall of your own). It wants the
owner's token, as `Authorization: Bearer <token>` (`bin/owner-token` prints it), or an agent's
token with the `terminals` right on that machine, made on the **Tokens** tab with **Terminals** set to write: such a token joins
and makes kept terminals of its machines and opens no other shell. One set to **Fenced**, the right
`terminals_fenced`, does so with terminals that see its folders alone, and with no other
([A fenced terminal](deploy.md#a-fenced-terminal)). What it is shown and every line
it enters is recorded, in serviceman's `data/`, out of its reach on every machine but serviceman's
own ([The terminals a token joined](deploy.md#the-terminals-a-token-joined)); a terminal joined with
the owner's token is not. It also refuses a websocket a browser page opens from another
site, so a page on the internet cannot reach your terminals through your browser.

For an Electron app such as Visual Notes this means: **connect from the main process**, not
from a page. Node sends no `Origin`, and passes; a page loaded from `file://` or its own
scheme is another site, and is refused. The main process holds the socket and passes the
bytes to the page that draws them:

    // main process
    const terminal_connect = require('./terminal_connect');
    const terminal = terminal_connect({url: 'http://127.0.0.1:8081', token: process.env.SERVICEMAN_TOKEN, remote: 'laptop', name: 'work', cols: 120, rows: 40});
    terminal.on('data', v => window.webContents.send('terminal-data', v));
    ipcMain.on('terminal-input', (event, text) => terminal.write(text));
    ipcMain.on('terminal-resize', (event, size) => terminal.resize(size.cols, size.rows));

    // page, with xterm.js
    xterm.onData(v => ipcRenderer.send('terminal-input', v));
    ipcRenderer.on('terminal-data', (event, bytes) => xterm.write(new Uint8Array(bytes)));

## A page of its own

[demos/terminal-web](../demos/terminal-web) is a whole terminal app in two files: a
small Node server that holds the connection to serviceman, and a page with xterm.js that
talks to it alone, so the page may be opened from anywhere that server answers.

    node demos/terminal-web/server.js
    # then open http://127.0.0.1:8090/

Nothing has to be set. It looks for serviceman where bin/run publishes it (127.0.0.1:3001),
then on its config default (127.0.0.1:8081), opens on serviceman's first machine, and prints
what it settled on. `SERVICEMAN_TOKEN` is the owner's token (`bin/owner-token` prints it),
without which serviceman answers nothing; `PORT`, `URL` and `?remote=<machine>` choose
otherwise.

Tabs as in the Shell tab (`1 · Shell ×`, `+`), the terminal over the rest of the window, the
one shown in the address, light or dark.

### With an ssh key

[demos/terminal-web-ssh](../demos/terminal-web-ssh) is the same page with a box for a
private key, for git pull and push from the terminals it opens:

    node demos/terminal-web-ssh/server.js
    # then open http://127.0.0.1:8091/

- The key is kept in that server's memory only; the page shows its kind, never the key.
- Each terminal + opens gets it before the page joins: an ssh-agent of the terminal's own
  (`trap` ends it with the terminal, `-t 8h` forgets the key in any case), and the key typed
  in with the echo off. It is never on the screen, in the history a later join is shown, or in
  a file on the machine.
- The host keys of GitHub and Bitbucket go to `~/.ssh/known_hosts` when they are not there, so the first clone or push asks
  nothing.
- A terminal opened before the key was given, or after Forget, has none.

### With files

[demos/files-web](../demos/files-web) is the ssh page with the machine's files beside the
terminals, for a developer to see how the files API is used:

    node demos/files-web/server.js
    # then open http://127.0.0.1:8092/

- The calls are in `fs_client.mjs`, one function a door, with fetch only: copy it into a page
  or a node program. The doors themselves are in the files API's own README,
  [modules/file_manager](../modules/file_manager/README.md#the-api).
- The page calls the API at its real addresses, `/api/v1/remotes/<machine>/fs…`; the demo
  server passes them through to serviceman as they are.
- The folder shown is watched, and the list follows the watch: the watch opens first, the list
  is read once it says `ready` and again after `resync`, and each event changes the list. A
  file written in the terminal shows in the list as it lands.
- New folder, New file, Upload (or a drop on the list), Move (a rename, or another folder:
  the whole new path), Delete, Download (a folder as one tar).
- Under the list, each request as it was sent, its answer and each event of the watch.
- The folder shown is in the address too, `?dir=`, so a reload comes back to it.

## From a shell

    node demos/terminal-client/attach.js laptop            # its terminals
    node demos/terminal-client/attach.js laptop work       # joins work here; Ctrl-] leaves it running

`SERVICEMAN_TOKEN=$(bin/owner-token)` brings the owner's token, which it needs;
`URL=http://127.0.0.1:8081` points it at another control port.

## Checked by

`tests/remote.test.js`, "a terminal kept on a machine outlives its page and its agent, and its tab ends it": a real agent; the client lists, joins,
types, leaves, the agent is killed and started again, and joined again the terminal hands back
what it printed; ended, it closes for whoever had it open and leaves the list.

`tests/agent_term.test.js`: a kept terminal, a machine shell and a web terminal end with
their shell, a job left in the background running on; a holder from before 1.27.3, its shell
gone, is ended with its files; a kept terminal goes on while one joined to it reads nothing,
and while its program takes nothing of what is typed.

The same file as the first, "a terminal is made with the variables and the folder asked for": the shell has them, a terminal
running already keeps its own, a bad name, a value that is not text and a missing folder are
refused without repeating the value, and so is an agent from before them.
