# App of a coding agent opens on a second remote with the address and token of the first

Milo's coding agent made him an app that lists the open issues of his tracker, and it runs on his VPS,
`vps1`. He typed the tracker's address and his token once, for that first line. Now he wants the app on
the computer under his desk too, where it is near when the network is not.

He tells the agent so. The agent has neither of the two: serviceman says a value to nobody, and Milo has
forgotten where he kept the token. It sends the same zip as `issues-2`, to the other remote, and the
address of its line ends in `&env_of=issues`.

## Expected

The line answers with the new app's link, and the page that opens there has Milo's issues on it already:
nobody was asked for anything. The token runs out one day, and he gives the new one to the first app.
The agent takes it over for the second by a call of its own, once the old one is taken away there, with
no zip and the token still unknown to it.

The token is in no answer, in no line of the log and in no line docker is run with. Another agent of his,
whose token makes apps of its own, asks for the variables of `issues` and is refused in words.

## Why

What an app needs and only a person has is asked for once. Asked again for every further place, it is
typed again, or kept in a note to be copied from, which is where a token leaks. serviceman has it already,
and whoever sends the versions of the first app could read it there: to hand it to the next one opens
nothing.
