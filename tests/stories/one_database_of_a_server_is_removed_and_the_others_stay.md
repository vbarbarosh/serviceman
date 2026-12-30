# One database of a server is removed and the others stay

Lena has one MySQL on her VPS, `vps1`, brought up from **Databases**: `shop` in it is her shop's,
and `trial` she made beside it to try something, and gave to a small app, `demo`. The trial is
over. She opens `trial`, presses **Remove…** at the foot of its page and types its name.

## Expected

`trial` goes, its data and its user with its password. The MySQL stays up as it was, and `shop`
in it: the shop answers, and starts again with its database. `demo`, which still picks `trial`,
does not start without it: its page says that `trial` is gone from `mysql-1`, and that another is
picked there, at **Variables**.

The MySQL whole, with every database in it, is the other button at the foot of the same page: it
asks for the name of the server, `mysql-1`.

## Why

A database is made beside others by one press, so one press takes it away again. While the only
way to be rid of `trial` was to remove its server, the shop's data went with it.
