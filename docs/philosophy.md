# Philosophy

## Nothing you could not do by hand

serviceman does nothing you could not do by hand. Each thing it does, on the page or on its
own, is a command you could type on the machine yourself; it only types it for you, at the
right moment.

| serviceman                         | By hand, on the machine                                  |
|------------------------------------|----------------------------------------------------------|
| Starts and stops a docker service  | `docker compose up -d`, `docker compose stop` in its folder; `docker run`, `docker stop` for one kept as an image |
| Shell in a container               | `docker exec -it <container> sh`                         |
| A terminal kept on a machine       | `socat -,raw,echo=0 UNIX-CONNECT:<agent>/terminals/<name>.sock` joins it |
| Processes, Ports, Disks, Packages  | `ps`, `ss`, `df`, `dpkg-query`                           |
| Upgrade packages                   | `apt-get full-upgrade`, `snap refresh`                   |
| Download a folder                  | `tar -cf -`                                              |
| Moves a service to another machine | `docker compose stop`, `tar -cf - . \| ssh vps1 tar -xpf -`, a line of `serviceman.json`, `docker compose up -d` ([the steps](config.md#moving-a-service-to-another-machine)) |

So what it makes is what the command would make: a container that `docker ps` lists, a
terminal you can join over ssh with `socat`. Nothing is kept in a form only
serviceman can read, and nothing it does needs serviceman to be undone. A feature that would
break this does not belong in serviceman.

## No magic

Magic is something done with nobody able to tell what happened or how. serviceman keeps it to
none, as far as it can: what it sets up on a machine is a file the ordinary tool runs, where
you would look for it, not calls to an API that only serviceman could make again. A docker
service, for one, is best a folder with its compose file: you read it, check it
(`docker compose config`), start it (`docker compose up -d`), mend it and stop it
(`docker compose down`) without serviceman, and what serviceman does to it is the same command
on the same file.

So a change is weighed by this too: one that would make something only through serviceman's
own calls says so before it is made, with the way it could be a file instead.

Where that stands now: a program is run in its folder by its own command line, as by hand. A
docker service kept as a folder is started and stopped by `docker compose up -d` and `docker
compose stop` in it ([a folder of its own](config.md#a-folder-of-its-own)); one kept as an image
in `serviceman.json` is still started by a `docker run` line serviceman makes from that entry at
each start, and the machine keeps no file of it. A database server, and
serviceman's PHP image, are made through the machine's Docker Engine API from JSON serviceman
writes, with no file or command behind them to run again. What containers write is copied, when a
service moves, by the machine's own `tar` run as root: by `docker run`, in an empty container that
sees that one folder and nothing else, so an agent that may run docker needs no `sudo` for it. The
line is in the agent's `agent_box_argv.js`, and works typed by hand. A token's fenced terminal is made
by the machine's own bubblewrap, by one file in the agent's folder that anybody can run there, and a box
of ai-box asked for from one by the machine's own `~/ai-box/bin/run`, through a second file beside it
([A fenced terminal](deploy.md#a-fenced-terminal)).

## serviceman sets the machines up; they carry the traffic

serviceman's part is to set the agents up: which one listens where, what each may reach, which
address it dials and on what port. The traffic itself goes from machine to machine over the
network they share, the tailnet, and not through serviceman. Two agents set up by hand would do
the same; serviceman writes it down and tells them, and what it set up goes on working while it
is away.

Where that stands now: the doors of a machine route by themselves
([A machine that takes the traffic](remotes.md#a-machine-that-takes-the-traffic)), a forward
whose two ends are one machine is joined by its agent
([Both ends on one machine](remotes.md#both-ends-on-one-machine)), a forward and a mount between
two machines go straight from agent to agent
([A port or a socket from one machine to another](remotes.md#a-port-or-a-socket-from-one-machine-to-another),
[Mounts](mounts.md#how-it-works)), so does a file or a folder copied from one machine to another
in Files ([Copies between machines](remotes.md#copies-between-machines)), and an app board is
answered by the agent of each machine it is on, straight to its apps
([App boards](config.md#app-boards)). Still through serviceman: a forward, a mount or a copy
whose agents cannot reach each other, a file uploaded or downloaded on its page, and a request
to serviceman's own door for a service on another machine. A copy is run by serviceman even
where it goes straight: each part is asked for from here, and none goes while serviceman is away.

## The page shows the command

What follows from it: a part of the page that shows something from a machine, or does
something to it, carries the command that does the same by hand, one click from the
clipboard. Processes copies its `ps`, a terminal the `socat` that joins it, Start its `docker start`.
The command is the one the agent actually ran, not one written again for the page, so it
cannot drift from what the page did. Paste it in a shell on the machine and you see the same
thing, or do the same thing, without serviceman.
