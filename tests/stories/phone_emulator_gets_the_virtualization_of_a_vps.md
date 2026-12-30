# Phone emulator gets the virtualization of a VPS

Zoe's coding agent built her a page that shows an android phone, to try her recipes app on it: the
phone is emulated by a program behind the page. An emulator crawls without the processor's
virtualization, `/dev/kvm`. She has two VPSes: `vps2` has none, its host keeps it to itself, and
`vps1` has it, open to root alone, as Ubuntu leaves it.

The agent sends the app with one line, as it sends the others, and `&devices=/dev/kvm` in its address.

## Expected

Sent to `vps2`, the line is refused before anything goes there: it has no `/dev/kvm`. Sent to `vps1`, it
is refused too, with the words that the machine's page opens it. Zoe opens the page of `vps1`, which
says it is closed to apps, and presses **Open it**: the page and the status turn to open, with nothing
restarted. The same line puts the app up, its program opens the device, and its next version does too.
Her other app beside it, sent with no word of a device, sees none. Moving the phone to `vps2` is refused
with the same words, and it stays where it runs.

## Why

An app that was put up without what it needs is an app that fails later, in the words of a library
nobody wrote here. The one who sends it learns at once which machine can run it and what is to be done
there; what is done is one rule in a file that she can read and take away; and an app that did not ask
has nothing more of the machine than it had.
