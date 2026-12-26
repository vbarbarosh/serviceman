// The pause after a reading is this many times as long as it took, or longer: a slow machine, or
// a slow link, is read for a tenth of the time
const PAUSE_TIMES = 9;

// Reads something again and again while it is looked at: `every` ms after the last answer, later
// where that one was long on its way. A browser tab out of sight reads nothing; shown again, it
// reads at once. Returns what stops it: a reading under way then is the last one.
//
//     const stop = read_repeat(5000, () => this.read_again());
function read_repeat(every, read)
{
    let reading = false;
    let stopped = false;
    let timer = null;

    async function again() {
        if (reading || stopped || document.hidden) {
            return;
        }
        clearTimeout(timer);
        const began = Date.now();
        reading = true;
        try {
            await read();
        }
        finally {
            reading = false;
            pause(Math.max(every, (Date.now() - began)*PAUSE_TIMES));
        }
    }

    function pause(ms) {
        if (stopped === false) {
            timer = setTimeout(again, ms);
        }
    }

    document.addEventListener('visibilitychange', again);
    pause(every);
    return function () {
        stopped = true;
        clearTimeout(timer);
        document.removeEventListener('visibilitychange', again);
    };
}

export default read_repeat;
