# The log

Every line has one shape. The rules are not ours — they are the house rules at
[vbarbarosh/rules](https://github.com/vbarbarosh/rules/blob/main/drafts/logs.md),
and that file is the source of truth; this one says how serviceman follows them.

    [2026-08-21T10:55:23.021Z][c8pox602ru6x][service_start_begin] service=whoami instance=1 type=docker of=["vps1"]

- **the time**, its own field, UTC to the millisecond
- **the group_uid**, a uid of its own: a `c` and eleven letters and digits
- **the sender**, the one place in the code that writes this line
- **the details**, terse and human first, as `key=value`

Three fields and nothing else. How long it took, what it answered and every
other measurement is part of the details.

The time is written to the file, always — a file says nothing else about when a
line was written. A runtime that stamps every line itself, as docker does, does
not need it: `SERVICEMAN_LOG_TIME=off` leaves it off stdout, and the file keeps
it either way.

There is no second, quieter log: every line goes to the daily file and to stdout.
Reading them — searching, following a uid, walking up `parent=` — is Logline's
job, not the control page's: see [Logline](config.md#logline). The page reads two
things out of them: [when a service ran](config.md#when-a-service-ran), and [the
visits to one](config.md#the-visits-to-a-service) that prints no lines of its own.

## What a value looks like

A value stands bare when it is a plain word — printable ASCII, no space, no
quote, no backslash, no square bracket — so what is in the file is exactly what
was sent, and it can neither run into the next word nor mint a `[tag]` of its
own. Everything else is JSON:

    reason="idle for 4s"        a value with spaces
    text="two\nlines"           a line break, escaped, never written raw
    note=""                     an empty value, still visible
    of=["vps1","vps2"]          a list keeps its shape
    ok=true                     true, false and numbers as they are

A key with nothing behind it is left out rather than written as `null`.

A line is kept under 2k bytes. What does not fit is cut on a character — never
inside a utf-8 sequence — and ends with the bytes left out: `...+4821`. The log
describes an event; it is not payload storage.

## How long it took

A measurement of a piece of work is written in seconds, to the millisecond, the
way the rules write it: `0.008s`, `4.512s`, `30.001s`. That is `request_end`,
`connection_end`, `socket_end_ok`, the `took=` of a start, the `in=` of a
restart that waits, and the `waiting=` of a start that is slow.

Two things keep another shape on purpose. A **human span** — how long a link
held, how long a service has been idle — stays as `4h 2m`, because
`14520.000s` says the same thing and nobody reads it. And **latency** stays in
milliseconds: `0.001s` hides exactly the difference that number exists to
show.

## The laws

1. **One line, three fields.** `[time][group_uid][sender] details` — nothing else. How long it
   took and what it answered belong to the details.
2. **The time is UTC, to the millisecond**, and it is its own field. The file always carries
   it; a runtime that stamps every line itself does not need it.
3. **A sender names the one place in the code that writes it.** Exactly one.
4. **Senders come in complements.** `_begin` is answered by `_end_ok` or `_end_error`, with
   `_tick` or `_progress` in between. A begin with no end means the work never finished —
   which is itself the finding.
5. **The tag holds a uid, not a time.** A uid is twelve characters — a `c` and eleven letters
   and digits, `c8pox602ru6x` — so it is one word to a terminal, a double click takes all of
   it, and it can never be read as a number. Nothing reads a uid, things only match it.
6. **Every group has a uid of its own.** No two are alike, so a tag names one piece of work and
   nothing else.
7. **`group_spawn` is the first line of a group** and names the group it came from. Only one
   group names no parent: the process.
8. **A group is written when it speaks.** The `group_spawn` line comes with the group's first
   real line, so a group that had nothing to say leaves nothing behind, and no uid is ever
   mentioned before it is explained.
9. **A value stands bare when it is a plain word**, and is JSON otherwise.
10. **A line stays under 2k bytes**, cut on a character, ending with the bytes left out.
11. **Nothing secret is ever written**: no tokens — not even a wrong one somebody tried — no
    query values, no bodies, no headers.

## One sender, one place

A sender is written from exactly one line of code, so the log and the source
point at each other:

    grep -rn service_start_end_error src/     # the one line that writes it
    grep service_start_end_error data/logs/*  # every time it ever happened

When two situations deserve two lines they get two senders — never one sender written twice.
Where several causes truly share a line, they share one function too: `remote_link_error` has
many reasons and one home.

Senders come in complements: `_begin` is answered by `_end_ok` or `_end_error`. A begin with no
end means that work never finished, which is worth knowing on its own.

## Traces

The first line of every group is `group_spawn`, and it names the group it came from. **Every
group has a parent, and there is exactly one group with none: the process.** serviceman writes
that one when it starts, and every uid in the file walks up to it.

**Coming up.** The boot group is the trunk of the file: every other group in the run below is a
child of it. The service that must always run is started under it, because the boot is what
asked:

    [2026-08-21T10:55:21.071Z][cuj0e3pihkge][serviceman_begin] config=/srv/serviceman.json services=3 remotes=1
    [2026-08-21T10:55:21.071Z][cuj0e3pihkge][serviceman_listen] address=127.0.0.1:3400
    [2026-08-21T10:55:21.071Z][cuj0e3pihkge][serviceman_route] host=["whoami.test"] service=whoami type=docker remotes=["vps1"] policy="on demand, sleeps after 2s idle"
    [2026-08-21T10:55:21.071Z][cuj0e3pihkge][serviceman_route] host=["term.test"] service=term type=external remotes=[] policy="always on"
    [2026-08-21T10:55:21.071Z][cuj0e3pihkge][serviceman_route] host=[] service=faller type=shell remotes=["vps1"] policy="always on, restart always"
    [2026-08-21T10:55:21.071Z][cuj0e3pihkge][serviceman_control] host=serviceman.localhost address=127.0.0.1:3401
    [2026-08-21T10:55:21.071Z][cuj0e3pihkge][serviceman_remote] remote=vps1 door="/api/v1/remote, with its token"
    [2026-08-21T10:55:21.071Z][cuj0e3pihkge][serviceman_log] dir=/tmp/claude-1000/-app/1be41a0a-a245-47cb-af28-f5d9e67993ac/scratchpad/demo5/logs
    [2026-08-21T10:55:21.096Z][c3n3yun6pjvg][group_spawn] parent=cuj0e3pihkge
    [2026-08-21T10:55:21.096Z][c3n3yun6pjvg][service_start_begin] service=faller instance=1 type=shell of=["vps1"]

**A visit to a sleeping service**, from the connection to the answer:

    [2026-08-21T10:55:23.020Z][cig5eushuucv][connection_begin] 127.0.0.1:45140
    [2026-08-21T10:55:23.021Z][cqhldlq3xclh][group_spawn] parent=cig5eushuucv
    [2026-08-21T10:55:23.021Z][cqhldlq3xclh][request_begin] GET /hello?token=*** {"from":"","host":"whoami.test","ip":"127.0.0.1"}
    [2026-08-21T10:55:23.021Z][c8pox602ru6x][group_spawn] parent=cqhldlq3xclh
    [2026-08-21T10:55:23.021Z][c8pox602ru6x][service_start_begin] service=whoami instance=1 type=docker of=["vps1"]
    [2026-08-21T10:55:23.021Z][c8pox602ru6x][remote_reserved] service=whoami instance=1 remote=vps1 of=["vps1"]
    [2026-08-21T10:55:23.046Z][c8pox602ru6x][docker_run] service=whoami image=demo/whoami remote=vps1
    [2026-08-21T10:55:23.109Z][c8pox602ru6x][service_start_end_ok] service=whoami instance=1 remote=vps1 upstream=127.0.0.1:35671 inside=8080 answered=200 took=0.088s
    [2026-08-21T10:55:23.112Z][cqhldlq3xclh][request_end] 200 0.091s whoami#1
    [2026-08-21T10:55:23.113Z][cig5eushuucv][connection_end] 0.093s pending=0

Four steps, and each one names the step above it: the container was started **because** a
visitor asked for a page, **on** a connection they opened, **against** this process — which is
`cuj0e3pihkge`, the group of the boot.

The status of the answer already says what happened, so the end of a request is neither an ok
nor an error: `request_end` carries the status, how long it took and the copy that answered,
and `cut_off` stands where the status would be when the visitor left before the answer.
`pending=` on `connection_end` is what was still unfinished on that connection when it closed.

A group may also say it is finished — `group_exit`, which the rules leave optional and
serviceman does not write. Its absence claims nothing; `connection_end` and every `_end_ok`
already say when a piece of work is over.

A tag is one word — a `c` and then letters and digits, nothing in it to break a double click
— so reading the log is a click and a paste:

    grep c8pox602ru6x data/logs/20260821.log   # what that piece of work did
    grep parent=cqhldlq3xclh data/logs/*.log   # everything the request set off
    grep parent=cig5eushuucv data/logs/*.log   # everything that client asked for
    grep docker_run data/logs/*.log            # every container this host ever started
    grep service_start_end_error data/logs/*   # every start that failed, ever
    grep -rn service_start_end_error src/      # the one line of code that writes it

**A browser is not one connection.** It opens several and spreads a page over them, so the
connection does not say which page a script belongs to. The `from` of a request does: it is the
referer, with its query values dropped, and it is empty when a visitor came on their own.

    [2026-08-21T10:55:23.122Z][cb1slkdxrw4e][request_begin] GET /style.css {"from":"http://site.test/","host":"site.test","ip":"127.0.0.1"}
    [2026-08-21T10:55:23.122Z][cb1slkdxrw4e][request_end] 404 0.000s site

What a **timer** causes — a service put to sleep, a remote measured — is a child of the process
group, not of the request that happened to be in flight when the clock struck:

    [2026-08-21T10:55:26.098Z][c2vkwxjpklx9][service_stop_begin] service=whoami instance=1 reason="idle for 3s"
    [2026-08-21T10:55:26.121Z][c2vkwxjpklx9][service_stop_end_ok] service=whoami instance=1

**A program that keeps dying** makes each restart a child of the start it retries, so the chain
says how it got here and the backoff is on the line:

    [2026-08-21T10:55:24.741Z][ce8rw66iyfme][group_spawn] parent=copebmomon3h
    [2026-08-21T10:55:24.741Z][ce8rw66iyfme][service_start_begin] service=faller instance=1 type=shell of=["vps1"]
    [2026-08-21T10:55:24.741Z][ce8rw66iyfme][remote_reserved] service=faller instance=1 remote=vps1 of=["vps1"]
    [2026-08-21T10:55:24.742Z][ce8rw66iyfme][program_begin] service=faller argv="/bin/sh -c node -e 'setTimeout(function () { process.exit(3); }, 300);'"
    [2026-08-21T10:55:24.742Z][ce8rw66iyfme][service_start_end_ok] service=faller instance=1 remote=vps1 took=0.001s
    [2026-08-21T10:55:25.063Z][ce8rw66iyfme][program_end] service=faller how="code 3"
    [2026-08-21T10:55:25.064Z][ce8rw66iyfme][program_restart_wait] service=faller in=4.000s restart=3

**A stranger at the door of a remote.** The address and the reason are kept; the token they
tried is not:

    [2026-08-21T10:55:23.154Z][c1847u2jmc0t][connection_begin] 127.0.0.1:35780
    [2026-08-21T10:55:23.155Z][cv6jqwrvnzwz][group_spawn] parent=c1847u2jmc0t
    [2026-08-21T10:55:23.155Z][cv6jqwrvnzwz][remote_refused] from=127.0.0.1 reason=unknown_token

**Going down.** On Ctrl-C, or a signal like it, serviceman stops nothing it started: the
first line names the programs it leaves running on their remotes, and the containers are left
running too. The file is flushed before the process leaves, so the last lines are always there:

    [2026-11-19T19:46:20.740Z][cmax6k0csq5n][serviceman_signal] signal=SIGINT programs_left=1:["llm"]
    [2026-11-19T19:46:20.746Z][cmax6k0csq5n][serviceman_end_ok] signal=SIGINT took=0.006s containers="left running" programs="left running"

The next serviceman takes the program back when its agent dials in, as old as it was, with no
port to answer on:

    [2026-11-19T19:46:32.862Z][c8zkmbyfarea][agent_call_ok] remote=vps1 method=program_probe service=llm slot=1 running=true took=0.000s
    [2026-11-19T19:46:32.862Z][cjzxfn8t6nkz][service_adopt_ok] service=llm instance=1 remote=vps1 upstream=none

A second Ctrl-C while the last lines are written does not wait for them.

Each run is copied out of the log as it was written: the coming up and the visits are one, the
stop another; only the path of the config is shortened, because the real one was a scratch
folder.

## The senders

### The process

| Sender                   | What it says                                                  |
|--------------------------|---------------------------------------------------------------|
| `serviceman_begin`       | The config it read, and how much is in it.                    |
| `serviceman_listen`      | The address the services are served on.                       |
| `serviceman_control`     | The hostname and the port of the control page.                |
| `remote_dropped`         | A link the host let go on purpose — a changed or removed remote — after telling the agent; or reset at once because the way to the remote stood (`reason="the way to it stood"`) or fell behind (`reason="the way to it fell behind"`): a quick call `waited=` 30 s or more, the remote still heard, its `file=` `sent=` bytes it `taken=` only part of, `late=` of them sent 30 s ago and not taken yet, its bytes `still=` that long, 30 s or more when they stood. |
| `serviceman_route`       | One service: its address, its kind, its policy.               |
| `serviceman_remote`      | One remote, and the door its agent dials.                     |
| `serviceman_log`         | Where these lines are written.                                |
| `serviceman_tag_nowhere` | A service asks for a tag nothing carries yet.                 |
| `serviceman_closed`      | The control page answers this host only.                   |
| `serviceman_exposed`     | `control.exposed` is on, and what that means.                 |
| `serviceman_error`       | serviceman broke on a request; the reason is in the words.    |
| `serviceman_signal`      | A signal came, Ctrl-C or one like it: the programs it leaves running. |
| `serviceman_end_ok`      | It stopped on a signal, how long it `took=`; its containers and programs were left running. |
| `serviceman_slept`       | A minute or more went by with nothing done, its computer asleep: `since=` when and `for=` how long. |
| `group_spawn`            | A group began, and the group it came from.                    |

The copies between remotes that the serviceman before was stopped in go on by themselves
([Over a restart of the server](../modules/file_manager/README.md#over-a-restart-of-the-server)):

| Sender                  | What it says                                                  |
|-------------------------|---------------------------------------------------------------|
| `transfers_restored`    | The list is as it was: how many are `going=` on, how many are `over=`, and whether it is `paused=`. |
| `transfer_continued`    | The copy that was under way goes on, `bytes=` how much of it was in. |
| `transfers_read_error`  | A kept file could not be read, or is not what it should be: `file=` which one, and why. That copy is off the list. |
| `transfer_walk_error`   | A folder's kept walk is not there, or not what it should be, and why: the folder is walked again, and copied from its start. |
| `transfers_keep_error`  | What is kept of the copies could not be written, and why; said once, until it can be again. The copies go on. |

### Visitors

| Sender             | What it says                                                                |
|--------------------|-----------------------------------------------------------------------------|
| `connection_begin` | A client opened a connection; every request on it is a child of this group. |
| `connection_end`   | It closed, how long it was held, and what was still unfinished on it.       |
| `request_begin`    | The method and the path, then who asked and which page sent them.           |
| `localhost_refused`| A name under `.localhost` asked from elsewhere than this computer: the name and who asked. |
| `request_end`      | The status, how long it took, and the copy that answered.                   |
| `request_wait`     | The start was slow, so the waiting page was shown.                          |
| `request_timeout`  | No answer within `request_timeout`.                                         |
| `upstream_error`   | The service did not answer, and why, with a hint where there is one.        |
| `socket_begin`     | A websocket was joined to a copy of a service.                              |
| `socket_end_ok`    | It closed, how long it was held, and by which copy.                         |
| `socket_end_error` | It never got that far.                                                      |
| `app_port_listen`  | An app listens on a port of its own: the app and the address.               |
| `app_port_listen_error` | It could not, and why; tried again every minute, said once per reason. |
| `tailnet_cert`     | tailscale gave the tailnet's certificate the apps' ports answer https with: its `domain`, and `until` when it ends. Said when it is new or renewed. |
| `tailnet_cert_error` | It gave none, and why (HTTPS off in the tailnet's DNS settings, and then none is asked for; tailscale away); then what serviceman does meanwhile. Said once per reason. |
| `app_port_close`   | An app taken out of the config, renamed, or with the ports turned off stopped listening on its port. |
| `app_port_apply_error` | Following the config for the apps' ports failed, and why; the next change is still applied. |

### Services

| Sender                    | What it says                                                |
|---------------------------|-------------------------------------------------------------|
| `service_start_begin`     | An instance is starting, and on what.                       |
| `service_start_end_ok`    | Where it answers now, and how long it took.                 |
| `service_start_end_error` | Why it did not start.                                       |
| `service_start_retry`     | A remote would not take it, so the next one is tried.       |
| `service_start_slow`      | It has been waited for over ten seconds, and what it does.  |
| `service_stop_begin`      | An instance is stopping, and why.                           |
| `service_stop_end_ok`     | It stopped.                                                 |
| `service_stop_end_error`  | It would not stop.                                          |
| `service_adopt_ok`        | It was already running and was kept, not started twice; `upstream=none` for a program with no port. |
| `service_gone`            | A copy was found gone, stopped by nobody here, and what showed it: a visitor it did not answer, or its remote back without it. |
| `program_killed`          | A program was asked to stop, did not, and was killed.       |
| `container_killed`        | A container took its whole stop timeout, so docker killed it. |
| `secret_written`          | A secret was kept, by name. Never the value.                |
| `secret_removed`          | A secret was taken away.                                    |
| `github_token_written`    | A token that reads a repository on GitHub was kept, by its name in Secrets. Never the value. |
| `secrets_file_remove_error` | The file of a program's secrets could not be taken off its remote once it had none; it was started all the same. |
| `service_gave_up`         | It failed to start too many times in a row; it is left alone. |
| `service_try_again`       | Something changed, so the count starts over.                |
| `service_scale_up`        | Another copy was warmed: the queue, or the pool being busy. |
| `service_scale_down`      | A copy was stopped: the pool is bigger than the work.       |
| `service_replace_begin`   | An app folder takes the new version sent to `<folder>.new`, and what it was doing. |
| `service_replace_end_ok`  | The new version is in and started; `data_dropped` when it brought a `data/` of its own, set aside. |
| `service_replace_end_error` | What refused or failed: nothing waiting, a `.old` left, `bin/configure`, `bin/build` or the start; and whether the version before is back. |
| `service_replace_back`    | The new version failed, at which `step=` and why: the version before goes back in its place. |
| `service_replace_back_error` | The version before could not be put back in its place, and why. |
| `service_replace_leftovers_error` | What only the new compose file ran could not be taken away. |
| `service_replace_old_error` | The new version runs, and the one before could not be removed: it stays at `folder=`. |
| `service_move_begin`      | A service moves to another remote: `from=`, `to=` and how many bytes go.  |
| `service_move_continued`  | A restart of serviceman was in the middle of it: it goes on from `step=`. |
| `service_move_end_ok`     | It answers on its new remote, and how long it took.         |
| `service_move_back`       | It goes back to where it was, and why.                      |
| `service_move_back_error` | What of the way back failed: the config, or the remote it was on. |
| `service_move_undo_error` | What was copied could not be taken away there; its page says so. |
| `service_move_end_error`  | It did not move, and is where it was.                       |
| `service_move_tidy_error` | It moved, and something small of it stayed on the old remote: its secrets, its container's restart policy. |
| `service_left_deleted`    | What a move left on a remote was deleted there, asked by a person: `paths=`. |
| `service_zip_begin`       | A new version came as a zip, by `PUT`, and how big.         |
| `service_zip_end_ok`      | Its files went to the remote and the replace is done: how many, their bytes, and the files of its own `data/` left out. |
| `service_zip_end_error`   | Why not: no app in the zip, a token that does not see the remote, or what the replace said.  |
| `service_github_put`      | A service was given a repository on GitHub, or another one: its address. |
| `service_github_replace`  | An app folder runs the last commit of its repository: the address, and `commit=`. |
| `service_github_delete`   | Its repository was taken away from it; it runs on.          |
| `image_pull_begin`        | An image is missing on a remote and is being fetched.       |
| `image_pull_end_ok`       | It is there now, and how long it took.                      |
| `image_pull_end_error`    | It could not be fetched; the first visitor will try again.  |
| `image_pull_error`        | The pre-pull itself broke, before any image.                |
| `docker_pull_no_pty`      | That remote has no `script`, so the download shows no progress.  |
| `docker_stdout`           | A line docker printed, as it printed it.                    |
| `docker_stderr`           | The same, from its error output.                            |
| `docker_run`              | A container was created. `devices=` what of its remote it was given, where it was given any: `["/dev/dri/renderD128","/dev/kfd"]` for a video card, `["nvidia.com/gpu=all"]` for one of NVIDIA's, and nothing where it asked for one and there was none. |
| `docker_start`            | A container that already existed was started again.         |
| `docker_recreate`         | The definition changed, or a program got its first secret or lost its last one, so the container was replaced. |
| `volume_create`           | A folder was made for a bind mount, on the remote.          |
| `program_step_begin`      | A lifecycle line is running: `step=install`, `stop`, …      |
| `program_step_end_ok`     | It finished, and how long it took.                          |
| `program_step_end_error`  | It failed, and what it said.                                |
| `program_folder_removed`  | The folder serviceman made for a program went with it.      |
| `program_begin`           | A `shell` service was run, with its command line.           |
| `program_stdout`          | A line the program printed, as it printed it.               |
| `program_stderr`          | And a line on the other stream.                             |
| `program_end`             | It stopped by itself, and how.                              |
| `program_follow_error`    | What it prints could not be read; said once, tried again.   |
| `program_restart_wait`    | The restart policy is waiting before trying again.          |
| `program_restart_cancel`  | A restart it waited for is called off: stopped, or removed from the config. |

### The agent

The agent on a remote writes the same shape of line, with a group for every attempt to
reach the host — so one dial-in reads as one story on both ends. `SERVICEMAN_LOG_DIR` gives it
daily files of its own — `logs/agent/20260823.txt` beside the agent, because a remote kept up
by systemd has nobody watching its stdout; an agent before 1.20 wrote `logs/20260823.log`, and
moves those days in there when it starts. `bin/status` beside it asks it what it is doing right now.

    [2026-08-23T00:05:29.424Z][ce0b2bi6rr4b][agent_begin] agent=1.0.0 built=2026-08-22T23:04:46.633Z node=v24.14.1 hostname=laptop url=http://serviceman:3001
    [2026-08-23T00:05:29.426Z][cqylf7b4xvwt][agent_connect_begin] url=http://serviceman:3001
    [2026-08-23T00:05:29.431Z][cqylf7b4xvwt][agent_connect_end_ok] remote=laptop
    [2026-08-23T00:05:29.435Z][cqylf7b4xvwt][agent_call_ok] method=program_probe service=writer slot=1 running=false took=0.000s
    [2026-08-23T00:05:32.407Z][cq2i4qoqyokf][group_spawn] parent=cqylf7b4xvwt
    [2026-08-23T00:05:32.407Z][cq2i4qoqyokf][agent_call_begin] method=program_install cwd=serviceman/writer line="git clone … && npm install"
    [2026-08-23T00:05:41.412Z][cq2i4qoqyokf][agent_call_end_ok] method=program_install step=install took=9.005s

**An `_end` line begins with the time it took, and then only what is new.** `0.160s`, and
after it whatever the line that began the work did not already say. The method, the remote,
the command and the folder are one line up under the same uid; repeating them says nothing:

    [c1a2f5fiub6u][agent_call_begin] remote=laptop method=docker argv="image inspect vbarbarosh/notes"
    [c1a2f5fiub6u][agent_call_end_ok] 0.160s

**A line of output is written as it was printed, and nothing else.** `agent_call_stdout`,
`program_stdout` and their stderr twins carry the command's own line, with no `key=` around it
and no `method=` or `remote=` repeated on every one of them: the sender says which stream it
is, the group says which work it belongs to, and the line above it already said the rest.

**A group is worth making when more than one line will hang in it.** The end of the process is
written in the group its start is in; a control request is written in the group of the
connection it came in on; what those cause gets groups of its own, because that is where the
lines are. A group holding a single line is a uid that never appears twice, which is a line
number with extra steps — and it costs two lines to say what one line already said.

**A group is for work worth following, not for every call.** Something that takes seconds — a
docker pull, an install line, a shell line somebody wrote — gets a group under the link and is
bracketed, so a reader sees it start and knows what is being waited for. Everything that is
over before the next line is written takes one line, in the link's own group. A group made for
a single call is a uid that never appears twice, which is no group at all.

`ping`, `stats` and `resources` are left out entirely — the host asks for those every half
minute, and they would bury the rest.

| Sender                    | What it says                                                |
|---------------------------|-------------------------------------------------------------|
| `agent_begin`             | What this agent is: version, build, node, hostname, host.   |
| `agent_connect_begin`     | It is dialling the host.                                    |
| `agent_connect_end_ok`    | The host took it, and which remote it is.                   |
| `agent_token_own`         | Joined, the host handed it a token of its own, kept beside the agent. |
| `agent_token_unknown`     | The host does not know the kept token: the next dial is with the one the agent was started with. |
| `agent_connect_end_error` | The host could not be reached, and why.                     |
| `agent_uninstall_ok`      | The host said this remote was taken out of its config: the agent stops, and `bin/uninstall` takes it out of systemd. `dir=` is its folder, kept with everything in it; `token=` when the token it kept was set aside. |
| `agent_uninstall_refused` | Told the same, an agent the installer did not put there only stops; `reason=` says which it is. |
| `agent_connect_wait`      | How long before it tries again.                             |
| `agent_link_end`          | The link closed, and how long it held.                      |
| `agent_link_error`        | The link failed while it was up.                            |
| `agent_host_quiet`        | Nothing from the host for 90 s, so the agent dials fresh.   |
| `agent_host_stood`        | Nothing from the host for 30 s while a file comes in: the way here stands, so the agent dials fresh. |
| `agent_call_ok`           | Something the host asked for is done, in one line.          |
|                           | A sender that says ok never carries `ok=true` beside it.    |
| `agent_call_error`        | It failed here, and why.                                    |
| `agent_call_begin`        | Slow work — a pull, an install, a shell line — is starting.  |
| `agent_call_end_ok`       | That work is over, and how long it took.                    |
| `agent_call_end_error`    | It failed, and what it said.                                |
| `agent_call_stdout`       | One line the command printed, as it printed it.             |
| `agent_call_stderr`       | And one from the other stream.                              |
| `agent_frame_error`       | A frame made no sense, so the agent closed the link.        |
| `agent_podman_helpers_error` | `bin.podman/` could not be written, and why: a container there has no limit ([Docker or podman](remotes.md#docker-or-podman)). |
| `forward_listen`          | A forward listens here, and where: a socket file or a port. |
| `forward_listen_error`    | It could not listen, and why; tried again every minute.     |
| `forward_close`           | A forward taken out of the config stopped listening.        |
| `mount_socket_listen`     | A mount's socket listens here, for its sshfs to dial, and where. |
| `mount_socket_error`      | It could not listen, and why; tried again at the next telling. |
| `mount_socket_close`      | A mount taken out of the config stopped listening.          |
| `peer_stream`             | Another remote's agent asked this one for a forward or a mount, straight, by its name; `refused` and why when it is not one serviceman wrote here, or the token is not this remote's. |
| `peer_stream_error`       | The service it leads to refused, or broke off, and why.     |
| `peer_copy_refused`       | Somebody asked this remote for a copy that is not open here, or with a secret that is not that copy's: its `id` as asked, and why. |
| `peer_copy_ask_refused`   | A copy open here was asked for what is not in the file or the folder it copies, and why. |
| `root_stuck`              | The remote's root half took a ping and answered nothing in 5 s: its one thread has stopped. Every job asks it again first and fails at once while it stays so; `bin/status` says `root stuck`. |
| `root_back`               | The root half answers again.                                |

What an agent says about sending its remote's lines to Logline:

| Sender                   | What it says                                                        |
|--------------------------|---------------------------------------------------------------------|
| `logline_collect_begin`  | Collection began: from which floor, which docker, the spool's cap.  |
| `logline_collect_end`    | It stopped, and why — switched off, or on again from a new floor.   |
| `logline_ship_error`     | A batch was not taken, and why; said once per reason, sent again.   |
| `logline_ship_ok`        | Batches go again after the error above.                             |
| `logline_batch_refused`  | Logline will never take a line as it is: `reason=` is its answer, `kept=` the file in `refused/` the line is put aside in. |
| `logline_lost`           | A container was removed before a line of it was read.               |
| `logline_docker_error`   | Docker could not be asked, and why; said once per reason, asked again every second. |
| `logline_docker_ok`      | Docker answers again after the error above.                         |
| `logline_follow_error`   | Following one container broke; it is followed again.                |
| `logline_collect_error`  | Collection could not start, and why.                                |
| `logline_spool_error`    | The spool could not be written, and why; said once, tried again.    |
| `logline_spool_ok`       | It is written again after the error above; `dropped=` lines lost.   |

What an agent says about keeping its remote's numbers for the charts:

| Sender                 | What it says                                                       |
|------------------------|--------------------------------------------------------------------|
| `agent_metrics_error`  | A sample could not be written, and why; said once, not every 30s.  |
| `agent_metrics_ok`     | Samples are written again after the error above.                   |
| `agent_uptime_error`   | servermon's lines could not be counted, and why; said once.        |
| `agent_uptime_ok`      | They are counted again after the error above.                      |

And about servermon, the remote's load every second (the [remotes](remotes.md) page):

| Sender                  | What it says                                                          |
|-------------------------|-----------------------------------------------------------------------|
| `servermon_begin`       | It was started: its pid, why (none, gone, new version, silent), its folder. |
| `servermon_begin_error` | It could not be started, and why; tried again in a minute.            |

**Everything an agent says, the host says too.** A line written on a remote is sent up its
link and written again here — **keeping its uid**, because that is what a uid is for: one group
is one group, and one `grep` finds it in either file. On this end that group hangs under the
link it came in on, and every line carries `remote=` to say whose words they are. The agent
keeps its own copy, so a remote with no link still writes its log.

**They are that remote's words, and written as no more than that.** `remote=` is the remote
the link belongs to, whatever a line says of itself. A key that is not a word is left out, and
the line goes without it. A line whose group or sender has another shape, whose sender is longer
than 64 letters, or whose group is one this end made (the group its link hangs under and every
group above it, up to the process) is not written. Each of these is said as `remote_link_error`,
once a link for each reason (`log_line_remote`, `log_line_key`, `log_line_shape`,
`log_line_group`), so a remote cannot fill the file with them either. So is a stream this
host dropped or refused for what the remote did with it: `stream_past_window` (`unread=` the
bytes sent and not read here, `window=` the room it had), `stream_room_unsent` (`room=` what it
made room for, `on_its_way=` what it had been sent), `streams_most` (`open=` and `most=`, 1024)
and `stream_before_hello`, each with `stream=` its number and
`then="that stream alone is over, and said once for this link"`. A line that is free
text (a line of output, the end of slow work) stays free text with no `remote=` in it: its
group says whose it is, and that group's `group_spawn` here names the link it came in on.

### Remotes

| Sender                 | What it says                                                     |
|------------------------|------------------------------------------------------------------|
| `remote_reserved`      | The remote an instance will run on, chosen from its list.        |
| `remote_joined`        | A remote added itself with the join token, and what it claimed.  |
| `remote_claimed`       | It dialled with its own token: the join token joins nothing under its name now. |
| `remote_renamed`       | A remote took a new name, `name=`, on its Settings, and what is kept under the old one went with it. |
| `remote_online`        | An agent dialled in, and what its remote is.                     |
| `remote_offline`       | The link dropped, and how long it held.                          |
| `remote_measure_ok`    | How far away it is and how fast the link runs.                   |
| `remote_measure_error` | The first measure after hello failed.                            |
| `remote_docker_found`  | A remote whose hello found no docker has one now (a remote booting says hello before its daemon answers): `docker=` its version. |
| `remote_docker_look_error` | Asking it again what docker it has failed, and why: it is asked again a minute later. |
| `remote_gpu_look_error` | Asking it how its video card stands, right before an app that is given one starts there, failed, and why: the app starts with the card as the remote said it last. |
| `serviceman_here_error` | A remote that connected did not say whether serviceman itself runs there, and why: its next Security look says it. |
| `link_test_begin`      | A test of its link began (**Test** beside its speed).                        |
| `link_test_end_ok`     | It is over: `idle=` round trip, `down=` and `up=` speeds, each way's longest call wait (`down_wait=`) and longest stand (`down_stood=`), and what each end dropped and sent again (`drops_here=`, `drops_there=`, `resends_here=`, `resends_there=`). |
| `link_test_end_error`  | It could not finish, and why.                                    |
| `remote_ping_error`    | The regular ping failed; `link=` says what became of it.         |
| `remote_unanswered`    | A call ran out of time while its link stayed up: the remote's calls wait in line. Said once. With a file on the link, `carrying=` files, the `file=` with the most bytes, its `way=` (to or from the remote), `sent=` and `taken=` (what the remote wrote) or `got=`, and `still=` since its bytes last moved. |
| `remote_answering`     | The first answer after that, a late one too, and how long it went without; the file on the link, the same way. |
| `remote_refused`       | A token no remote holds, one already in use, or the join token for a remote that joined before. |
| `remote_link_error`    | The link itself misbehaved; the reason is in the words.          |
| `remote_said`          | The agent asked for a line to be written.                        |
| `remote_service_lost`  | A dropped link put a service out of reach.                       |
| `remote_service_error` | Waking that remote's services went wrong.                        |
| `apt_begin`            | Updates began to be installed on the remote.                     |
| `apt_end_ok`           | They are installed; `lines=` how many apt printed.               |
| `apt_end_error`        | apt failed or was cancelled; `reason=` its last line.            |
| `apt_all_begin`        | Install on N was pressed on Updates: `remotes=` the remotes, `held=` the one serviceman runs on, which goes last. |
| `apt_all_end`          | Every one of them ended: `ok=` and `failed=` how many.          |
| `apt_all_error`        | Running them broke, and why.                                     |
| `apt_cancel_error`     | Cancel all could not reach a remote to stop its run.             |

### Copies between remotes

| Sender                 | What it says                                                     |
|------------------------|------------------------------------------------------------------|
| `transfer_begin`       | A copy of a file or a folder had its turn: its `id=`, `from=` which remote and `path=`, `to=` which one and `dir=`. |
| `transfer_asks`        | It does not fit where it goes, and waits for an answer: `bytes=` what all asked for with it needs, `free=` what there is. |
| `transfer_fits`        | Told to, it brings what fits: `files=`, `bytes=`, and `left=` how many files do not. |
| `transfer_way`         | How its bytes go now: `way=straight`, from one remote's agent to the other's, or `way=serviceman`, over the two links, and `why=` they do not go straight. Said when it changes. |
| `transfer_stalled`     | Its bytes stood still for 30 s, and the step was cut: `read=` and `taken=` how far each end got, `way=straight` when they went that way. |
| `transfer_paused`, `transfer_resumed` | It was paused where it stood, and goes on.        |
| `transfer_end_ok`      | It is over: where it landed, its `bytes=`, and `left=` how many names of a folder were left out. |
| `transfer_end_error`   | It failed for good, and why.                                     |
| `transfer_cancelled`   | It was given up.                                                 |

### Forwards

| Sender                | What it says                                                             |
|-----------------------|--------------------------------------------------------------------------|
| `forwards_told`       | A remote was told the forwards it listens for; `failed=` names any that could not. |
| `forwards_tell_error` | Telling it failed, and why; said once per reason.                        |
| `forward_error`       | A connection through a forward could not reach the far end, and why; said once per reason in a row. |
| `forward_here_listen` | serviceman itself listens for a forward, where (a socket file or a port), and `owner=` the socket was given to when it runs as root. |
| `forward_here_listen_error` | It could not, and why; tried again every minute, said once per reason. |
| `forward_here_close`  | A forward set aside, changed or taken out of the config stopped listening here; its socket file is gone. |
| `forward_here_apply_error` | Following the config for those forwards failed, and why; the next change is still applied. |
| `forward_set_aside`   | A forward a token asked for was set aside, as the token was revoked or may no longer hold it: the forward, the token's label and why. |
| `forward_set_aside_error` | Setting them aside failed, and why; the token is revoked or changed all the same. |

### Mounts

| Sender               | What it says                                                             |
|----------------------|--------------------------------------------------------------------------|
| `mounts_told`        | A remote was told the mounts it makes; `states=` where each one stands, said when one changed. |
| `mounts_tell_error`  | Telling it failed, and why; said once per reason.                        |
| `mount_error`        | A mount's sshfs dialled and its folder could not be reached, and why: the folder's remote offline, a folder that is not there; said once per reason in a row. |
| `root_mounts_keep_line`  | On a remote: the root half's minute mounted or unmounted something. |
| `root_mounts_keep_error` | On a remote: a mount failed, and why; said once per reason.          |

### Shared folders

| Sender                    | What it says                                                          |
|---------------------------|-----------------------------------------------------------------------|
| `shared_home_begin`       | The home began to be set up on a remote, at its tailnet address.       |
| `shared_home_end_ok`      | Redis and Garage run there, and the volume is made.                    |
| `shared_home_end_error`   | Setting it up failed; `reason=` what the remote said.                  |
| `shared_folder_created`   | A folder was made in the volume.                                       |
| `shared_folder_deleted`   | A folder and its files were deleted, into juicefs's trash for a day.   |
| `shared_mount_set`        | A folder was given a path and a mode on a remote.                      |
| `shared_mount_removed`    | A folder was taken off a remote.                                       |
| `shared_told`             | A remote was told its table of mounts; `mounted=` how many are.        |
| `shared_tell_error`       | Telling it failed, and why; tried again every minute, said once per reason. |
| `root_shared_keep_line`   | On a remote: the root half's minute mounted, unmounted or started something. |
| `root_shared_keep_error`  | On a remote: a mount or the home failed, and why; said once per reason. |
| `remote_restart`         | On a remote: the root half is restarting it, the host answered first; `by=` with what. |
| `remote_restart_error`   | On a remote: that command failed after the answer, and why; the host says the remote is still up. |
| `root_apt_lists_fetched`  | On a remote: the root half fetched apt's package lists, older than 6 hours; `took_ms=`, `age_ms=` how old they were. |
| `root_apt_lists_error`    | On a remote: that fetch failed; `code=` apt's, `reason=` its errors; said once per reason, tried again an hour on. |

### Databases

| Sender                    | What it says                                                          |
|---------------------------|-----------------------------------------------------------------------|
| `database_up_begin`       | A database server began to be brought up on a remote: its engine, version and sample.  |
| `database_up_end_ok`      | It is up; `port=` its port on that remote's 127.0.0.1.                |
| `database_up_end_error`   | Bringing it up failed; `reason=` what failed: the remote, docker, MySQL or the sample. |
| `database_make`           | A database was made in a server, with a user of its own.              |
| `database_drop`           | A database was removed with its user: `database=` its server, which stays with the others, `name=` the database. |
| `database_remove`         | A server was removed: its container and its volume, every database in it. |
| `database_url_given`      | **Copy URL** asked for a database's URL, its password in it: `name=` the database, `remote=` the remote it is for. The URL is not written. |
| `database_forwards`       | Where a server's port shows up on other remotes was written: `forwards=` its forwards now, `removed=` those taken out. |
| `database_port_moved`     | Docker gave a server another port at a start (the remote or its docker restarted): `from=` the one it had, `to=` the new one. |
| `database_forwards_follow`| Its forwards come from the new port now; `forwards=` their labels.   |
| `database_port_error`     | Its port could not be read again, and why; tried again while its remote stays online.  |
| `database_forwards_error` | Its forwards could not be taken out with it, and why: Forwards lists them. |
| `database_root_held`      | A MongoDB made before root was held to its container is held now: root signs in from inside it alone. |
| `database_root_error`     | Root could not be held to its container, and why; tried again at the remote's next dial-in. |
| `database_tls_made`       | A public port's certificate was made, for the addresses `at=`: a client takes the new `<server>-ca.pem`. |
| `database_firewall`       | A public port's firewall rules were written: `removed=` how many of serviceman's went, `added=` the addresses let in, `active=` whether ufw is on. |
| `database_firewall_error` | Its firewall could not be told, and why: ufw, or sudo for it, is not there, or the remote is away. |
| `data_browser_read`       | A page of a database's documents was read with **Browse**, as its own user: `collection=` which, `filtered=` whether a filter was typed, `count=` how many came, `took_ms=` how long the database took. What was typed is not written. |
| `data_browser_aggregate`  | A page of what a pipeline makes of a collection was read with **Browse**: `collection=`, `stages=` whether a pipeline was typed, `count=`, `took_ms=`. The pipeline is not written. |
| `data_browser_insert`     | A document was added with **Browse**, as the database's own user: `collection=`. The document is not written. |
| `data_browser_replace`    | A document was edited with **Browse**: `collection=`. Neither the document nor its `_id` is written. |
| `data_browser_remove`     | A document was deleted with **Browse**: `collection=`. Its `_id` is not written. |

### Logline

| Sender                  | What it says                                                            |
|-------------------------|-------------------------------------------------------------------------|
| `logline_token_issued`  | Logline issued a remote its token, bound to these addresses.            |
| `logline_told`          | A remote was told where its lines go, or that they go nowhere; `floor=` is from when.  |
| `logline_tell_error`    | Telling it failed, and why; said once per reason, tried again every minute. |
| `logline_token_revoked` | A remote that left the config had its token taken back.                 |
| `logline_revoke_error`  | Logline could not be reached to take it back; tried again every minute. |
| `logline_sweep_error`   | The minute's round of telling broke before it began.                    |
| `logline_update_begin`  | Update Logline was pressed on Logline's page.                           |
| `logline_update_put`    | The files that differed were put in Logline's folder on its remote; `files=` how many. |
| `logline_update_ok`     | Its project was started again; `restarted=` the services that mount a file that was put. |
| `logline_update_error`  | The update stopped, and why: Logline's remote not found, a file not put, docker failing. |
| `logline_days_forgotten` | The days of lines before `before=` were dropped in Logline from its page; `days=`, `rows=`, `bytes=` what went. |
| `logline_days_forget_error` | Dropping them failed, and why: Logline away or refusing, or ClickHouse refusing a day. |

### Problems

What is wrong, looked at every minute and after every upgrade; the control page shows the same
list, in a bar under its header and first on its Health page.

| Sender                   | What it says                                                            |
|--------------------------|-------------------------------------------------------------------------|
| `problem_begin`          | Something is wrong, seen twice a check apart: where, what, and why.     |
| `problem_end`            | It is mended, and how long it lasted.                                   |
| `problems_check_error`   | A remote could not be looked at, and why; what was wrong there stays.   |
| `security_checked`       | The Security page looked at a remote: `ports=` it listens on, `knocked=` from outside, `answered=`, or `not_knocked=` why not. |
| `security_check_error`   | The look at a remote broke, and why; its row says the same.             |
| `security_view_error`    | No checks could be made of what a remote's look found, and why: said once, its row says the same until the next look, and the other remotes keep theirs. |
| `security_mended`        | A click on the Security page mended a remote: `mend=` what (`ssh_passwords_off`, `ssh_passwords_on`, `auto_updates_on`).  |
| `security_mend_error`    | That mend failed, and why (sshd refused the file, no root half…); its check says the same. |
| `device_opened`          | **Enable** on a remote's page opened a device of it to its apps: `device=` which (`/dev/kvm`, or `gpu`, its video card).  |
| `device_open_error`      | It did not, and why (no root half, what udev said); the page says the same. |
| `remote_restart_asked`  | A remote was asked to restart from the page (a kernel card's or its Updates' **Restart**). |
| `remote_restart_going`  | Its root half answered and is restarting it: `by=` with what (`systemctl reboot`, `shutdown -r now`). |
| `remote_restart_down`   | Its link went: it is down, and has ten minutes to dial in again. |
| `remote_restart_back`   | Its agent dialled in on a new boot: `down_ms=` how long it was away; a Security look follows at once. |
| `remote_restart_error`  | The restart ended without the remote back, and why: refused, still up on the same boot three minutes on, or not back in ten. |
| `remote_restart_look_error` | The look after it broke, and why; the restart is over all the same. |
| `vulnerabilities_seen`   | The problems bar was closed on new critical CVEs: `remotes=` whose are seen now, for every page. |
| `apt_containers_ok`      | After an upgrade, everything that ran before runs again; `started=` names the ones serviceman started. |
| `apt_containers_down`    | After an upgrade, `down=` names what ran before and cannot start now; the upgrade's own lines say why. |
| `apt_containers_unknown` | What ran before the upgrade could not be read, so nothing is brought back after it. |
| `apt_containers_error`   | Bringing them back broke, and why.                                      |

### The control page

| Sender                       | What it says                                                              |
|------------------------------|---------------------------------------------------------------------------|
| `control_change`             | Something was changed, by whom, and where.                                |
| `control_refused`            | A caller that is not this host was turned away.                        |
| `control_cross_site_refused` | A change sent from a page on another site was turned away.                |
| `control_error`              | An action asked from the page failed.                                     |
| `control_token_refused`      | A request with no token, one nobody holds, or one asking past its rights, an app it did not make among them. |
| `control_token_used`         | An agent's token was used, by its label, and for what. How it went is in [its history](deploy.md#what-each-token-did). |
| `control_token_made`         | An agent's token was made: its label, remotes, rights, folders, what its fence has besides them (`fence_with`) and apps, and whether it is kept to the apps it makes (`apps_own`). |
| `control_token_changed`      | Its label, remotes, rights, folders, `fence_with`, apps or `apps_own` were changed; the token stayed. |
| `control_token_rotated`      | It was given a new value; the old one is refused from then on.            |
| `control_token_revoked`      | One was revoked.                                                          |
| `control_token_cut`          | A connection a token held open was cut, as it was revoked, rotated or changed: the right it was let in with, the remote, and why. |
| `token_uses_error`           | A token's history was not written, its disk full or read-only, and why: `lines=` how many uses are missing from it. The requests went on. |
| `token_uses_dropped`         | The history of a token revoked 90 days before was taken off the disk, and the recordings of its terminals with it. |
| `terminal_record_error`      | The recording of a terminal joined with a token was not written, its disk full or read-only, and why: the token, and the use it was joined with. The terminal went on; a minute later a new part is tried. |
| `terminal_commands_error`    | A line entered in such a terminal was not added to the token's `commands.log`, and why. It is in the token's history all the same. Said once a minute at most. |
| `terminal_records_dropped`   | [Recordings](deploy.md#the-terminals-a-token-joined) took more than 10 GB, and the oldest parts of them went: `parts=` how many, `bytes=` how much they took. |
| `terminal_records_error`     | The oldest parts could not be taken off the disk, and why.                |
| `control_signed_in`          | The page was signed in with the owner's token.                            |
| `control_sign_in_refused`    | A token that is not the owner's was tried at the sign-in.                 |
| `config_saved`               | The config was written, with the hash of what went in.                    |
| `config_change`              | What the new config did to the running services.                          |
| `app_files_put`              | An app of files got a zip: its name, whether it was new, its files and bytes. |
| `app_folder_put`             | An app was put on a remote by one call, a new one or its new version: its name, whether it was new, the remote, its files and bytes, and the [boards](config.md#app-boards) it is on. `back=true` for one that took [the folder it had before](config.md#an-app-removed-and-put-back); `env_of=` the app whose [variables](config.md#the-variables-another-app-has) were asked for, and `env_copied=` the names of those copied. |
| `service_gpu_given`          | A new version of an app that had no [video card](config.md#the-video-card) asked for one: its entry has it now, and the version starts with it. |
| `service_gpu_taken_back`     | That version did not start: the one before goes on without the card, as it was. |
| `service_gpu_error`          | The config could not be written for either, and why: the app starts with what its entry says. |
| `board_app_left`             | A new app sent `beside` another was left off a board that has that one, and why: its name is something else's on one of the board's remotes. |
| `app_folder_unmake_error`    | A new app failed on its way, and something of it could not be taken away: `left=` what, its container, its folder or its variables, and why. |
| `app_folder_rename_begin`    | A call gives an app on a remote [another name](config.md#another-name-for-an-app): both names, the remote, and how the app stood. |
| `app_folder_rename_end_ok`   | It has it, and `was_up=true` runs under it again.                          |
| `app_folder_rename_back`     | It could not be given it, at which step and why: the old name is put back. |
| `app_folder_rename_back_error` | Something could not be put back, and why: `left=` the folder that stayed at its new place. |
| `app_folder_rename_end_error` | How that ended, as the call was answered.                                |
| `app_title_put`              | An app on a remote was given another title, or none, and nothing of it was restarted. |
| `app_env_put`                | A call changed [the variables of an app](config.md#the-variables-of-an-app), and it runs with them, or will: `set=` and `taken=`, the names, and `env_of=` the app those it lacked were copied from. Never a value. |
| `app_env_save`               | One of them was typed over on the app's page, or `taken=true` away: its name. The next start has it. |
| `app_env_forgotten`          | A service is gone from the config, or another took its name, and the variables kept for it are gone too. |
| `app_env_settle_error`       | Variables kept for an app are in its `env` in the config too, and could not be taken out of there, and why. The ones kept win all the same. |
| `app_files_renamed`          | An app of files took a new name, its folder and its addresses with it.    |
| `app_github_put`             | An app was taken from GitHub, a new one or its new version: its name and the repository's address. |
| `app_php_put`                | A PHP file became an app on a remote: its name, the file, its bytes, the remote, and whether it is Adminer. |
| `app_file_browser_put`       | A file browser was put on a remote: its name, the remote, its folder (`kept` or its path), its port and its files. |
| `php_image_begin`            | serviceman's PHP image began to be made on a remote, for a PHP app's first start there. |
| `php_image_end_ok`           | It is made; `ms=` how long it took.                                       |
| `php_image_end_error`        | Making it failed; `reason=` what docker said, and the start fails with it. |
| `shell_begin`                | A shell was opened inside a container.                                    |
| `shell_end_ok`               | It was closed.                                                            |
| `shell_refused`              | A shell was asked for from somewhere it may not be asked.                 |
| `shell_cross_site_refused`   | A shell asked for by a page on another site was turned away.              |

## What is never written

- **No secrets.** A remote token or a token of the control door never appears, not even the
  wrong one somebody tried. Of a service's secret and of an app's variable there is the name alone.
- **No query values.** `path=/report?token=***` keeps the shape of the request and drops what
  was in it, because a query can carry a visitor's password. `control_token_used` and
  `control_change` keep theirs: they are calls to serviceman's own API by the owner or a token
  let in, whose query is a folder or a remote (`path=/home/user/navplace`), never a secret.
- **No bodies and no headers.** What a service and its visitor say to each other is theirs.
  [A token's history](deploy.md#what-each-token-did), which is no log and stays on this host,
  has what a call asked for in its body and the program that made it, with every secret left out.
- **No reads of the control page.** It polls every second; only what it *changes* is written.
  A service's **Logs** tab, which reads its lines again every 3 seconds, writes none either,
  nor does Logline's viewer on the control page: its queries are POSTs, but reads, and a line
  about each would reach Logline and come back to the viewer, following live, as a new line.

## Where the lines go

`data/logs/<yyyymmdd>.log`, next to the config, one file a day. The file is closed and flushed
before serviceman exits, so the last lines — the ones that say why it stopped — are always
there. `SERVICEMAN_LOG_DIR` moves the folder; `SERVICEMAN_LOG_DIR=none` writes no files and
leaves stdout as it is.
