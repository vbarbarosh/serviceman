# Docker folder pulls its images again and runs the new one

Juno keeps her wiki on her VPS, `vps1`, as a docker service in a folder of its own:
`compose.yaml` runs `demo/wiki-moved:latest`, a tag its makers push every release over. She
opens it at `wiki.localhost`, and it runs. A release later she opens its page and picks
**Pull its images again** under **⋯**.

## Expected

`docker compose pull` runs in the folder. Its container was made from the image the tag stood
for before, so the wiki is stopped and `docker compose up -d` makes the container again from the
new one; the next visit is answered by it. Picked again when nothing newer came down, it pulls
and stops nothing.

## Why

A tag is no version: a machine that has an image by that name never asks again. A docker
service kept as a folder is pulled as a person pulls it there, with the lines they would type.
