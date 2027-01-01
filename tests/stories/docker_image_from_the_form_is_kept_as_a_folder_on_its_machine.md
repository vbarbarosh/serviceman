# Docker image from the form is kept as a folder on its machine

Ivy adds Grafana on her VPS, `vps1`, with **New service**, **Docker image**: the image
`grafana/grafana:11.2.0` on port 3000, one variable, `GF_SECURITY_ADMIN_USER=ivy`, and
`/var/lib/grafana` kept. Review says it is written as `services/grafana` on `vps1`, and she
presses **Create**.

## Expected

`services/grafana` on `vps1` holds `compose.yaml`, which runs the image on a port of the
machine's loopback with `env_file: env` and `./data/var-lib-grafana:/var/lib/grafana`, `env`
with her variable, and `data/var-lib-grafana/`. `serviceman.json` keeps the folder, the port
and the address, and no image. Her first visit to `grafana.localhost` runs
`docker compose up -d` in the folder and is answered.

## Why

A docker service is a folder a person can read and run by hand: `docker compose ps`, `logs` and
`up -d` in it do what serviceman does, and the image, its variables and what it keeps are
written there once, not in two places.
