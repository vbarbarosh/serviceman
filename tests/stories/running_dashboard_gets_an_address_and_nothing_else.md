# Running dashboard gets an address and nothing else

Dan already runs a dashboard on port 3000 of the computer serviceman runs on, started and kept
up his own way. He wants a name for it, nothing more. With **New service** he adds it as
`dashboard`, something already running at `127.0.0.1:3000`, at `dashboard.localhost`.

## Expected

`http://dashboard.localhost` is answered by the dashboard at once. serviceman starts nothing
for it: no program, no container, and **Start** is refused with why. When the dashboard goes
down, the address stays, answered 502 until it is back.

## Why

What Dan keeps up himself stays his: serviceman cannot bring it back, so it only gives it an
address and never claims to run it.
