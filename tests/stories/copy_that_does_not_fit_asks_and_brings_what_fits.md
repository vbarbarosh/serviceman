# A copy that does not fit asks, and brings what fits

Sol keeps his films on his laptop and wants them on his VPS too. In **Files** he ticks the folder
and the one film beside it, presses **Copy to…**, picks the VPS and goes to make tea. The VPS has
room for some of them, not for all.

## Expected

Nothing has gone when he is back. The page says how much room is free there and how much his films
need, and has two buttons: **Copy what fits**, with how many files that is and how big they are, and
**Don't copy**. He presses the first. The films that have room arrive whole, the VPS keeps a little
free, and the page says how many did not fit and names them.

Had he pressed the other, nothing of them would be on the VPS.

## Why

A copy that goes on until the disk is full does not only fail itself. Whatever else writes to that
disk stops with it: a database, a log, an app that saves. So everything ticked is counted before its
first byte goes, and held against the room there is; and it is the person who knows whether half of
the films is better than none.
