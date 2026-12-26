// What draws the screen of `terminal` as it stands, on one just made of the same size:
// `serialize`, its addon, says what is on it, its colours and most of its modes; that the cursor
// is hidden, and the rows a program keeps from scrolling, the terminal is asked itself, as a
// program asks its own.
async function terminal_screen_drawn(terminal, serialize)
{
    let said = '';

    const listener = terminal.onData(v => (said += v));
    await new Promise(v => terminal.write('\x1b[?25$p\x1bP$qr\x1b\\', v));
    listener.dispose();
    const drawn = [serialize.serialize({scrollback: 0})];
    const region = /\x1bP1\$r(\d+);(\d+)r/.exec(said);
    if ((region !== null) && (`${region[1]};${region[2]}` !== `1;${terminal.rows}`)) {
        const buffer = terminal.buffer.active;

        // Taking the rows puts the cursor at the top
        drawn.push(`\x1b[${region[1]};${region[2]}r\x1b[${buffer.cursorY + 1};${buffer.cursorX + 1}H`);
    }
    if (said.includes('\x1b[?25;2$y')) {
        drawn.push('\x1b[?25l');
    }
    return drawn.join('');
}

module.exports = terminal_screen_drawn;
