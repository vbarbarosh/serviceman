# Page of files says who came and which link leads nowhere

Tess keeps the page of her choir as a folder of files, `choir`, at `choir.localhost`: no program
runs behind it, so nothing there prints a line. She sent its address to the singers, and wants to
know whether anyone came and whether everything on it opens for them.

## Expected

She opens `choir` and its **Logs**. Each visit is a line there, the newest last: the answer, what
was asked for, how long it took, who asked and the page they came from. One has an amber edge,
`404 GET /poster.pdf … from /concerts.html`: the link on her page of concerts leads nowhere. She
sends the folder again with the poster in it, which is a line too, and the poster opens for the
next one who asks. With serviceman restarted, every line is still there.

## Why

A folder of files says nothing of itself, and serviceman, which answers for it, wrote it all down
in its own log. Tess should not have to know that log is there, nor search it.
