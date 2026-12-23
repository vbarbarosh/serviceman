# Token tells what an agent did with it, even once revoked

Mia gave her coding agent a token: the files of `~/notes` on her VPS, and nothing else. It works
at night. This morning there is a folder in her notes that she did not make, and she wants to
know what else the agent did, and whether it kept to what it was given.

## Expected

She opens **Tokens** and presses the agent's row. Its **History** has everything it did, the newest
first, in words and as it was asked: the folder it made, the file it wrote, when, on which machine,
how it was answered, how long it took and which program asked. **Refused** leaves what it tried past
its rights, each with the reason: a file outside `~/notes`, the secrets. Neither the token nor the
text it wrote is in it.

She presses **Revoke…**. The agent is refused at once, and its history stays, under **Revoked**. The
history is files in serviceman's `data/`, so `zcat` and `grep` read it as well as the page does.

## Why

A token acts in her place while she is not looking. That it was "used 5h ago" does not say whether
it did its work or went through her files. What it did, what it tried and what stopped it are what
she decides by: keep it, take a right away, or revoke it. And it is after a token leaked and was
revoked that she needs to know the most.
