# Folders copied between two servers go straight from one to the other

Olga moves her films and her photos from an old server, `server1`, to a new one, `server2`, both
dialled in and both on her tailnet. serviceman runs on her laptop, on a slow line at home. In
**Files** on `server1` she picks the two folders, **Copy to…** `server2`, and watches the copies
go.

## Expected

The two folders arrive whole, one after the other: every file as it was, under each of its names,
with its links and its empty folders. Each copy says it goes straight, names the file on its way
and how far it is, and the bytes never pass her laptop: what serviceman read for the two copies is
a small part of one of them.

## Why

serviceman sets the machines up, and they carry the traffic. Two servers on one network copy at
the speed between them; through a laptop at home the same bytes come down its line and go up it
again. serviceman still runs the copy, what goes next, a pause, what is left out, and tells each
machine what the other may read: the folder copied, for as long as the copy goes.
