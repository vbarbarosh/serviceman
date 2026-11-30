# Docker image starts on the first visit and sleeps when idle

Bea has a docker image of her app, `demo/whoami`, which answers on port 8080, and a VPS,
`vps1`, dialled in. With **New service** she adds the image as `whoami` on `vps1`, at
`whoami.localhost`, put to sleep after a quiet while. Later she opens
`http://whoami.localhost`.

## Expected

Adding it starts nothing: the service is stopped and no container is made. Bea's first visit
starts the container on `vps1` and is answered by her app. With no visit for the quiet while,
the container is stopped; the next visit starts it again and is answered as the first was.

## Why

An app nobody visits costs nothing: serviceman keeps its address and starts it on demand,
which is what serviceman is for.
