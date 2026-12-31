# App takes its next version from a private repository with a press

Xenia keeps the scores of her chess club in an app she wrote, a folder with `bin/run` on her VPS,
`vps1`; the scores are in its `data/`. Its code is in a private repository on GitHub, `you/scores`.
Each new version took her two lines: one to fetch the zip of the last commit, one to send it to the
app. She wants to push, and to say herself when the club gets it.

## Expected

Under **⋯** on the app's page she picks **New version, from GitHub…**. The card **GitHub** opens in its
**Settings**: she pastes the address the browser shows and a token made for that one repository, and
presses **Connect**. The app goes on as it runs, and the card says that its last commit runs there
already.

She pushes two commits. The page says **2 newer commits on GitHub** and names the last one, and the
club still sees the version before. She presses **Update**: `bin/build` runs, the new version
answers, and every score is there.

The next commit does not build. The version before is back at once, and the page says which commit
it was and what the build printed. She pushes the fix, and one more press brings it.

The token is on no page and in no answer, no line of the log, not in the config, and not on her VPS.

## Why

What she wrote is on GitHub already, so sending it from her laptop as well was work twice. The press
stays hers: a push is often half of something, and the club should not meet it.
