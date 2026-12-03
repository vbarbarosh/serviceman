# Docker folder starts with compose up and sleeps with compose stop

Finn keeps his shop on his VPS, `vps1`, as a folder of its own: `compose.yaml` names the image
`demo/shop` and its port 8080, published on `127.0.0.1` at a port docker picks; `env` beside it
holds its settings, `data/` what the shop keeps. He adds it as a docker service on `vps1` with
that folder, at `shop.localhost`, put to sleep after a quiet while. Later he opens
`http://shop.localhost`.

## Expected

serviceman.json holds the shop's name, its machine, its folder and its address, nothing of
what runs. Adding it starts nothing. Finn's first visit runs `docker compose up -d` in the
folder and is answered by his shop. With no visit for the quiet while, `docker compose stop`
runs there and the container is stopped, kept; the next visit runs `docker compose up -d`
again and is answered as the first was.

## Why

The folder is the service: what runs, with what, is read in its `compose.yaml` and `env`, and
`docker compose up -d` or `stop` typed in it does what serviceman does.
