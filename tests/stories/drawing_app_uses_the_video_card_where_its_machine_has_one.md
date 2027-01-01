# Drawing app uses the video card where its machine has one

Inga's coding agent made her an app that draws a picture from a sentence. On a video card that takes
seconds, on a processor minutes, and it does either: it looks for a card as it starts, and its page says
which of the two it draws on. Her `vps1` has no card. Her `desktop` has one, closed to everybody but
root.

The agent sends the app with one line, as it sends the others, and `&devices=gpu` in its address.

## Expected

Sent to `vps1`, the app goes up, and draws on the processor. Inga has it moved to `desktop`, and it goes
up there as well, on the processor still. The page of `desktop` says that the card is closed to apps; she
presses **Open it**, and the page turns to open. The picture being drawn is not disturbed: from its next
start the app draws on the card, the same app, with nothing sent again. Her other app there, recipes, sent
with no word of a card, sees none. Its next version reads a recipe off a photo and asks for the card in its
line: it has it from that start on, with nothing pressed. Inga keeps the card for the pictures and takes it
off the recipes on their page, and the version after, which asks again, does without. When she takes the
card out of the computer, the app starts all the same, and draws on the processor.

## Why

A card makes this app faster, not possible. Refused for want of one, it would be kept from every machine
it runs on well enough, and a card taken out would take the app with it. So nothing fails for a card: the
app uses what is there as it starts, its page says what that is, and the page of the machine says what is
to be done for more. A version asks for what it has a use for by now, and is given it, but not over what a
person took away by hand.
