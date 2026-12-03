# Docker folder already running is taken as it is and wakes at its door

Gus runs an echo app on his VPS, `vps1`, from a folder he keeps by hand: `docker-compose.yml`
names the image and publishes its port 80 at `127.0.0.1:18080`, nothing more, no name for its
container. He started it there himself with `docker compose up -d`. serviceman runs on his
laptop. He adds the folder by hand as a docker service on `vps1` at `echo.example.com`, port 80,
put to sleep after a quiet while, and has `vps1` answer that name at its own door. He opens the
address and leaves it; later, with his laptop closed, he opens it again.

## Expected

serviceman takes the echo app as it runs: it says it runs at once, starts nothing, and the
first visit is answered by the container compose named, `echo-web-1`. With no visit for the
quiet while, `docker compose stop` runs in the folder. With serviceman stopped, the next visit
at `vps1`'s door runs `docker compose up -d` there and is answered by `echo-web-1` again.

## Why

A folder kept by hand is a service as it is: nothing in its compose file is written for
serviceman, which runs there the lines Gus types there and reaches the container that
publishes the port, whatever compose named it.
