# An app moves from the laptop to a VPS with its files

Rosa wrote a notes app and keeps it on her laptop, at `notes.example.com`. Her family uses it by
now, and the laptop is closed at night. She opens the app's page, **⋯**, **Move to another
machine…**, and picks her VPS.

## Expected

Before anything is touched the page says what goes, from where to where and how much it is. She
presses **Move it to vps1**: the app stops on the laptop, its folder goes over with all in it, a
key only she may read still private there, `bin/configure` runs for the machine it is on now, and
it starts. Her family finds it at the same address with every note it had.

What the laptop had is there still, as it was when the app left, and the app's page says so with a
button: **Delete it on laptop…**. It is deleted when she presses that and says yes, and not before.

## Why

To move an app by hand is a dozen commands in the right order, and the wrong order loses notes: a
copy made while the app runs, a second one left running at the old place, a folder deleted before
the new one answers. Here the order is always the same, and nothing on the old machine is deleted
until the app has been seen to answer on the new one, and then by a person alone.
