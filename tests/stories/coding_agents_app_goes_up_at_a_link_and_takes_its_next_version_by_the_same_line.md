# Coding agent's app goes up at a link and takes its next version by the same line

Rita's coding agent wrote her a small app, a list of the plants to water: `bin/run`, a program of a
few lines that serves the page, and `data/watered.txt`, where the app keeps when each one was
watered last. She wants to open it in her browser, and to have it better tomorrow, and not to
make a service, a folder and an address of it by hand each time her agent writes something.

She gave the agent a token: **Apps** at **Create**, so kept to the apps it makes, on her VPS, `vps1`.
The agent zips the folder and sends it with one line, `curl -T plants.zip`, that names the machine and
the image it runs in.

## Expected

The line answers with the app's link, and the page opens there. Its first try breaks, a word misspelt
in `bin/run`: the answer has the step it failed at and what the program printed, nothing of it is left,
and the same line, the word mended, makes the app. The next day the same line sends the next version:
the same link opens it, and what the app wrote down since is as it was. The agent asks for its apps and
sees this one, and how it stands. Rita's own app on that VPS is not on its list, and a new version of it
is refused.

## Why

What an agent makes is of use once it runs somewhere and has a link, and an agent has one hand, a
command line: one call, one answer that says where the app is or what broke, in the words the program
used, so it mends it by itself. Its token opens that and no more: the app runs in a container that sees
its own folder alone, and what else is on the VPS is Rita's.
