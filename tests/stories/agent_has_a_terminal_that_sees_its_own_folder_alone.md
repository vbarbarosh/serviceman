# Agent has a terminal that sees its own folder alone

Otto wants his coding agent to tidy his notes on his home server and run the script that prints them.
It needs a terminal for that. His taxes and his ssh keys are on the same server, in the same home, and
he does not want to trust an agent not to look.

## Expected

On **Tokens** he presses **New token**, and in the line **Terminals** he presses **Sandboxed** and types
the folder, `~/notes`. He ticks the server, and the page asks it: ready to fence its terminals. Were
something missing there, the page would say what, with the command to run.

The agent opens its terminal and is in `~/notes`. It reads and changes the notes, and `node` runs as it
does outside. The home beside them is empty: no taxes, no keys. It sees no program but its own, and
nothing on the network. The terminals Otto has open on the server are not in its list, and it can
neither join nor end them.

In the morning the agent's terminal is among the server's own on the page, marked **sandboxed**. In the
token's **History** is every line the agent entered, the one that looked for the taxes too.

## Why

A shell does whatever its user may do, so a token with the whole of the terminals is a token to
everything in the home. The recording says afterwards what an agent did; the fence is there before. It
is made by bubblewrap, a program of the machine itself, and nothing in it asks serviceman: with
serviceman stopped the terminal is fenced as it was.
