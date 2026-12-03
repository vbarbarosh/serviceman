# Docker folder takes a picked database into its env

Kira keeps her shop on her VPS, `vps1`, as a docker service in a folder of its own:
`compose.yaml` runs its `web` service with `env_file: env`, and `env` holds her own `TZ=UTC`.
She brought up MySQL on `vps1` from **Databases**, with a database `shop` in it. While the
shop runs, she opens its **Settings**, its **Data** tab, and picks `shop` with **+ Database**.

## Expected

The shop starts again. `env` keeps her lines as they were and gets serviceman's block under
them, `DATABASE_URL` with the database's own user and password, by the server's name on the
databases' network. A `compose.override.yaml` beside `compose.yaml`, its first line saying
serviceman wrote it, gives `web` that `env` and the `serviceman-databases` network, and
`docker compose up -d` makes the shop from them; her `compose.yaml` is as it was. Typed by her
in the folder afterwards, `docker compose up -d` makes nothing new. Removed from the tab, the
database goes: the block goes from `env`, serviceman's `compose.override.yaml` with it, and her
`TZ=UTC` stays.

In a folder that has a `compose.override.yaml` of its own, the pick is refused with a sentence
saying so, and nothing is kept; a database picked before that file came stops the next start
with the same sentence, and the file stays hers.

## Why

A database is given to a docker service kept as a folder in the files compose reads there, so
what runs is still what a person reads in the folder and runs by hand, serviceman away too.
`compose.yaml` stays hers, and `compose.override.yaml` is the file compose reads beside it by
itself.
