# App folder in an image runs on a VPS with podman

Greta's VPS, `vps1`, has podman, run by her own user, and no docker. Her notes app is a folder
there: `bin/configure` makes its `data/`, `bin/build` builds it, `bin/run` runs it, all with the
node of an image, `node:26-alpine`. She adds it as `notes`, at `notes.localhost`, as she would on
a machine with docker. Then she does the same on a VPS that has podman and not catatonit, which
podman runs a program under.

## Expected

The VPS's page says it has podman, and which. Greta's first visit downloads the image, runs
`bin/configure` and `bin/build` in it and answers, and what they wrote in the folder is hers. Stop
stops the container, and the next visit starts the same one. An agent restarted on the VPS leaves
the app running, and finds it. However many names the app looks up, the VPS keeps ports of its own:
what carries the app's network has a limit.

On the VPS without catatonit the first visit says at once that it is missing and how it is
installed; nothing is downloaded and nothing is set up. Once it is there the next visit is
answered, with nothing on the machine restarted.

## Why

Podman runs containers for a user who has no root on the machine and no docker, and takes
docker's own lines. A few it takes otherwise: the user in the container, the image's name, the
program it uses as an init, the one that carries its network. Those are serviceman's to know, and a
service is written once for both.
