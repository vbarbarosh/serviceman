# Coding agent's app has its address and token from its first start

Yara's coding agent wrote her a small app that lists the open issues of her tracker. It cannot show
one without two things only she has: the tracker's address and a token of hers. She does not want to
hand them to the agent for good, to leave them in the zip, nor to open a settings page and type them
there once the app runs and shows nothing.

She types them where the agent's line is sent, and the line carries them beside the zip, in a header:
`curl -T issues.zip -H "X-App-Env: …"`. The token it is sent with makes apps on her VPS, `vps1`, and
no more than that.

## Expected

The line answers with the app's link and with the names of the two variables, and the page that opens
there has her issues on it already. The next version is sent without them, and has them all the same.
When the tracker's token runs out the page says so. A call of its own takes the new one, with no zip
and nothing of the address said again, and the issues are back.

The token is told by nobody after that: it is in no answer, in no line of the log and not in
`serviceman.json`, and docker is given it in no line it is run with.

## Why

An app that needs a token is of no use until it has it, and the moment to ask for one is before the
app is made, when the person who has it is there. A value in the zip would be in every copy of the
zip, one in the address in every log on its way, and one typed on a page afterwards means a first
start that fails for a reason nobody did wrong.
