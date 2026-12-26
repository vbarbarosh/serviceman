# Terminal of an agent is played the next morning

Nils gave his coding agent a token with **Terminals** on his VPS. It has a whole shell there, and it
works while he sleeps. In the morning a program he did not install is running, and he wants to see
what was done, as if he had sat beside it.

## Expected

He opens **Tokens** and presses the agent's row. Its **History** has the terminal the agent joined,
and every line it entered in it, in the words the terminal showed: `cat notes.txt`. Where the agent
typed a password, at a prompt that hides it, the row says how many characters were typed and at which
prompt, and the password is nowhere: not on the page, not in a file, not in the log.

He presses a line. Its page has the **Recording** of the terminal, at the moment the line was
entered, and **Play** goes on from there. Every line entered is beside it with its time, a click
away.

The recording and the lines are files in serviceman's `data/`, out of the reach of whoever is in the
terminal: `asciinema play` plays the one, `grep` reads the other. The token itself reads neither.

## Why

A shell does whatever its user may do, and a log on the machine is the shell's to change. That a
terminal was "joined for 6h, 2.1MB back" does not say whether the agent ran the tests or took the
keys. What was entered says where to look, and what was shown says what came of it.
