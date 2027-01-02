# App of a coding agent taken off a remote is put back with its data

Petra's coding agent made her an app where she writes down what grows in her garden, and put it on her
VPS, `vps1`. In November she takes it off: nothing grows, and she likes a short list of apps. The agent
sends one line, `curl -X DELETE`, with its token, **Apps** at **Create**, kept to the apps it makes.

In March she wants it back, and tells the agent no more than that. It sends the zip it has, by the line
that made the app the first time.

## Expected

The line answers as for a new app, and says `"back": true`: the page opens at its old link with all she
wrote last year on it. A version that does not start, sent first by mistake, is refused with what it
printed, and costs her nothing: what she wrote is there for the next line.

Another agent of hers that wants the name `garden` is told that the folder there is somebody's, and
touches none of it.

## Why

Nothing but a person deletes what an app kept, so the folder of an app taken off stays. Were it in the way
of the same app later, she would have to open the files of her VPS and take away the one thing she wants
back. Whose folder it is is known: the token that made the app is the one that asks for it.
