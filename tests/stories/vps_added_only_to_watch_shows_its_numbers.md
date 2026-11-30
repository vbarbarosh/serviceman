# VPS added only to watch shows its numbers

Ann has a VPS and only wants to see how it is doing. On **Remotes** she makes a
**New remote**, `vps1`: the page keeps it with a token of its own and gives her the two lines
to run there. She runs them on the VPS: the first fetches `serviceman-agent.js` from
serviceman, the second runs it with the token.

## Expected

`vps1` is online on the page, with its hostname, its CPUs, its memory and its disk. The
config file holds `vps1` and its token, as the page added it, and nothing more: no service is
made and nothing is started on the VPS. An agent that comes with a token no machine holds is
refused, and says why.

## Why

Watching a machine is the first thing serviceman is used for, and it needs only the agent.
What runs on the VPS stays Ann's to ask for, and the token is what makes `vps1` hers.
