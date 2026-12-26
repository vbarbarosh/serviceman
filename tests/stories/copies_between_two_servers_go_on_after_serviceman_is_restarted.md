# Copies between two servers go on after serviceman is restarted

Abe has two folders to bring from an old server, `server1`, to a new one, `server2`: his films
and his photos, 80 GB, a night's work. In **Files** he picks both, **Copy to…** `server2`, and
leaves them. In the middle of the films he updates serviceman, which stops it and starts it
again.

## Expected

The copies are on the list as they were, the films under way and the photos after them, and
both go on by themselves once the two servers have dialled in again: the films from the part
they had reached, not from their start. Both folders arrive whole, with no part of a file left
beside them. What is over stays on the list until he clears it.

## Why

A night's copy is not something to watch, and serviceman is restarted for reasons of its own: an
update, a reboot, a crash. The disks keep what has arrived; what serviceman alone knew, what was
in line and how far it was, is written down after every step, so a restart costs a copy no more
than a dropped link does.
