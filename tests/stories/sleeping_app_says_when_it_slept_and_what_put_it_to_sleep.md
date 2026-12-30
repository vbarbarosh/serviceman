# Sleeping app says when it slept and what put it to sleep

Theo keeps an app for his plants, `plants`, a program on his laptop at `plants.localhost`. This
morning its first page took a moment to come, and he wants to know what the app was doing before:
whether it had crashed, somebody had stopped it, or it only slept.

## Expected

He opens `plants`: under what it is stands **When it ran**, a row a day, today last, and at the
end of each how long it ran that day. He points at the green band: `10:02 – 10:24 · ran 22m ·
slept: idle for 10m`, so nothing was wrong, and the orange tick before it says how long the start
took that he waited for. He presses **Stop** and points again: `stopped by hand`. With serviceman
restarted all of it is still there, and `grep service=plants` in serviceman's log shows the same
lines.

## Why

An app that sleeps when nobody visits looks, to whoever waits for its first page, like one that
is broken. serviceman knows when it put it to sleep and why, and wrote it down: Theo should see it
where he looks at the app, not have to know which lines to search for.
