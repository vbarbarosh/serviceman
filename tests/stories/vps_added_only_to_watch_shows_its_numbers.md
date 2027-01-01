# VPS added only to watch shows its numbers

Ann has a VPS and only wants to see how it is doing. On **Machines** she makes a
**New machine**, `vps1`: the page keeps it with a token of its own and gives her one command to
run there. She runs it on the VPS: it puts the agent into a folder of its own in her home folder,
`serviceman-agent`, and has systemd keep it up.

## Expected

`vps1` is online on the page, with its hostname, its CPUs, its memory and its disk, and its
numbers: how busy its CPUs are, how much memory and disk are free. They are servermon's, which
the agent starts because it keeps a log folder, and servermon writes them there. The
config file holds `vps1` and its token, as the page added it, and nothing more: no service is
made and nothing is started on the VPS. All the agent keeps there is in `serviceman-agent`; her
home folder has nothing else new in sight. An agent that comes with a token no machine holds is
refused, and says why.

## Why

Watching a machine is the first thing serviceman is used for, and it needs only the agent:
the one command as the page gives it, with nothing to know besides. A machine online with no
numbers is not watched. What she wanted was to see a machine, not to tidy up after the agent: a
home folder strewn with its files is hers no more.
What runs on the VPS stays Ann's to ask for, and the token is what makes `vps1` hers.
