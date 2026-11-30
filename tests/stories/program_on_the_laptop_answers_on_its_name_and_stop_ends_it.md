# Program on the laptop answers on its name and Stop ends it

Cleo works on an app on her laptop, which is dialled in as `laptop`. Its dev server is a
program, `node watch.js`, that starts a builder of its own and answers on port 8080. With
**New service** she adds it as `app`, a program on `laptop` run in the app's folder, at
`app.localhost`. She opens `http://app.localhost`, and later presses **Stop**.

## Expected

The first visit starts the program in its folder on the laptop and is answered by it. **Stop**
ends the program and the builder it started, the whole process group, and the service is
stopped.

## Why

A program is served as an image is: an address, started when asked for. Stop is what a person
would do by hand, Ctrl-C in its terminal, which takes the whole group with it, so no builder is
left behind holding its port.
