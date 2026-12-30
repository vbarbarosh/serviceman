# Agent is given one machine for its apps with one press

Wes's coding agent wrote an app and asks to be let put it on his VPS, `vps1`. His laptop is dialled in as
well, and a diary of his own runs on the VPS. He opens **Tokens** for the first time and presses **New token**.

He says who it is for. Of the five lines under **What may it do?** one is **Apps**. It stands at **None** and
says what he looks for: *With Create it puts up its own, with Write it changes yours too.* He presses
**Create**, and the line says what that is: *It puts up its own apps, updates and removes them. Yours it
cannot touch.* He ticks `vps1` and makes the token.

## Expected

The agent puts its app on `vps1`, sends the next version of it, and removes it. The laptop is refused to
it, and so is the diary: it sends no version of it, does not start, stop or remove it, and has it on no
list. The two levels beside **Create** are as they read, too: **Read** has the diary with its address and
sends nothing, and **Write** sends the diary a new version and removes it.

## Why

A person who gives a right decides one thing: may this agent put apps up, and its own alone or mine too.
What an app is made of, a page, a container, a zip, is another matter, and three lines about that hid the
one that was meant. So it is one press for apps of every kind, and the sentence beside it is held to what
serviceman then lets through.
