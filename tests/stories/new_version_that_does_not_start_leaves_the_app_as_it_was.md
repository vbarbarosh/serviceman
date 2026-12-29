# New version that does not start leaves the app as it was

Vera keeps the family's shopping list, an app in a folder on her VPS, `vps1`, at `list.localhost`.
Late in the evening her script sends the next version with one `curl -T list.zip`. It draws the list
with a module she has on her laptop and forgot to put in the zip: on the VPS the new version ends
the moment it is started.

## Expected

The list answers as it did before she sent anything, with every line the family wrote. Her script is
told both: that the version before is back and runs, and why the new one does not, in the words the
program itself printed. Nobody was at the VPS. She puts the module in the zip and sends it again:
the new version runs, the list in it, and nothing of the old one is left beside it.

## Why

A version that works on one machine and not on another is found out only by starting it there. The
one that worked is still at hand at that moment, so an app that was up before a new version came is
up after it, whatever came of it.
