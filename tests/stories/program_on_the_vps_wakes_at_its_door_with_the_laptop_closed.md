# Program on the VPS wakes at its door with the laptop closed

Eve keeps her notes app on her VPS, dialled in as `vps1`: a program, `node notes.js`, in its
folder there. serviceman runs on her laptop. With **New service** she adds the app as `notes`,
a program on `vps1` that sleeps after a quiet while, and has `vps1` answer `notes.example.com`
at its own door. Eve opens the address and leaves it; later, with her laptop closed, she opens
it again from her phone.

## Expected

The first visit starts the program in its folder and is answered by it; left quiet, it goes to
sleep. With serviceman stopped, the next visit at `vps1`'s door starts the program again, as it
was started before, in its folder, and is answered by it.

## Why

A machine answers its own addresses with serviceman away, and a service asleep is one of them:
its agent kept how the program was last started, and starts it again from that, as it starts a
container that sleeps. The laptop is where the service is written down, not what keeps it
running.
