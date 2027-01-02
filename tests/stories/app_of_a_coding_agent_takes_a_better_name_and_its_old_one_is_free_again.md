# App of a coding agent takes a better name and its old one is free again

Kurt's coding agent put up a first try of an app where he writes down his runs, and called it `test1`.
He has written his runs there for a week, and now it is an app he wants to keep: it should open at
`runs`, with every run in it, and `test1` should be there for the agent's next try.

He tells the agent, and it sends one line, `curl -X PATCH`, with its token, **Apps** at **Create**, kept
to the apps it makes.

## Expected

The line answers with the app's new link once the app answers there, and every run is in it. Its old link
opens nothing. The agent's next try goes up as `test1` on the same VPS at once, with none of Kurt's runs,
and the next version of his app goes to `runs`, by the line it knows, over the one that is there. Asked
first for `diary`, the name of an app Kurt put up himself, the line is refused in words, and the app he
writes in is not stopped for it.

## Why

A name is picked before anybody knows what an app is worth, and its link is what a person types. Without
this the way to a better name is a second app: its data carried over by hand, its variables given again,
and a folder left on the VPS that keeps the old name taken.
