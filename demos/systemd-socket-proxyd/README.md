# A docker service that sleeps and wakes

The first request starts a docker compose service;
a minute with no connection stops it again.
systemd does it with the three unit files in `systemd/`:
nothing to install on a Linux machine with systemd 246 or newer.

## How it works

A unit is a text file of settings that systemd reads;
its ending says what it is:
`.socket` holds a port, `.service` runs a program.
So `echo.socket` is not a socket: it tells systemd which port to hold.

- `systemd/echo.socket`: systemd holds port 8080 at all times.
- `systemd/echo-proxy.service`: the first connection starts it,
  as `Service=` in `echo.socket` says.
  `systemd-socket-proxyd` passes each connection on to 127.0.0.1:18080,
  and exits once no connection has been open for a minute.
- `systemd/echo-docker.service`: the proxy needs it,
  so it starts first.
  `docker compose up -d`, then a wait until the app answers HTTP.
  Once the proxy is gone nothing needs it: `docker compose stop`.
- `compose.yaml`: the app, the image `traefik/whoami`:
  an HTTP server that echoes each request back.

A request that comes while the app starts waits in the port's queue:
it is answered once the app is up, never refused.
The port stays open while the app sleeps, so the next request wakes it.

## Try it

    sudo bin/install

It copies `compose.yaml` to `/srv/echo` and the units to
`/etc/systemd/system`, pulls the image and turns the socket on.
It stops first if port 8080 or 18080 is taken, and names the port.

The units and the container, every second:

    watch -n1 "systemctl list-units 'echo*' --all --no-legend; docker ps -a --filter name=echo-web"

What they do, with the time of each step:

    journalctl -f -u echo.socket -u echo-proxy.service -u echo-docker.service

A request:

    curl http://127.0.0.1:8080/

The proxy and the app go active, and the container comes up.
After a minute with no request, the proxy exits and the container stops;
`echo.socket` stays active, holding the port.
The next `curl` starts it all again.

For a real service, the idle time is `--exit-idle-time=10min`
in `systemd/echo-proxy.service`;
run `sudo bin/install` again after the change.
The demo listens on 127.0.0.1 only;
`ListenStream=8080` in `systemd/echo.socket` opens every address.
Other ports: `ListenStream=` in `systemd/echo.socket`;
18080 in `compose.yaml`, `systemd/echo-proxy.service`
and `systemd/echo-docker.service`.

## Remove it

    sudo bin/uninstall

It turns the socket off, stops the proxy and the app,
removes the container, its network and its image, and deletes the files.
