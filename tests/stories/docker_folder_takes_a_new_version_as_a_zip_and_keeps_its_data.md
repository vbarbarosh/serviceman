# Docker folder takes a new version as a zip and keeps its data

Hana keeps her blog on her VPS, `vps1`, as a docker service in a folder of its own:
`compose.yaml` runs the image `demo/blog:1` on port 8080, and `data/posts.txt` holds her posts.
She opens it once at `blog.localhost`. Then she sends the next version from her laptop as
`blog.zip`, the way the page's **New version, a zip…** sends it: its `compose.yaml` runs
`demo/blog:2`, and it holds a `data/` of its own, a draft she was trying there.

## Expected

The blog is stopped, everything in its folder but `data/` is replaced by the zip's files, and
`docker compose up -d` runs there again. Her posts are as they were: the zip's own `data/` is
left out, and the answer says how many files it held. The next visit is answered.

## Why

A docker service's folder takes a new version as an app folder does: the folder is the service,
and its `data/` is the service's working space, which nothing sent ever overwrites.
