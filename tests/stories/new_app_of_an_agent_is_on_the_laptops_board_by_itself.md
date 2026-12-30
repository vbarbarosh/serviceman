# New app of an agent is on the laptop's board by itself

Paul opens his apps on his laptop from a board, `apps.localhost`. His diary is on it, a small app
that runs on his VPS, `vps1`. His coding agent makes him more of them, and sends each to `vps1` with one
line and a token kept to the apps it makes. On the laptop a new one answered `404 Not Found` until he
opened **Boards** and dragged it onto the board himself: the boards are his, and the token may not
touch them.

Now the agent says in its line which app the new one belongs with: `&beside=diary`.

## Expected

By the time the line is answered the app is on the board, last, after the diary: its card is on the
board's page and its address opens it, on the laptop, and the answer names the board. One sent with no
word of the diary is on no board and answers `404` there. Paul takes the first one off the board by hand,
and its next version, sent by the same line, leaves it off. The agent still reads no boards and writes
none.

## Why

Whoever makes an app knows what it belongs with, and a board is where Paul looks for it: an app that has
to be put there by hand is an app he does not find. What he then does with his board is his alone, so the
word is read once, for a new app, and no version after it says it again.
