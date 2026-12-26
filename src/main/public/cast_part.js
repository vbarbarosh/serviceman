import {markRaw} from 'vue';

// One part of a recording, as serviceman gives it, asciicast v2, ready to be played: {part, cols,
// rows, events}, `cols` and `rows` the size it begins with, each event {ms, short_ms, code, text}
// at its moment in the whole recording, `short_ms` with every wait shortened to `wait_ms`
// (token_recording_read). Thousands of events, that nothing changes: Vue does not watch them.
function cast_part(text, part, wait_ms)
{
    let ms = part.from_ms;
    let short_ms = part.from_short_ms;

    const events = [];
    const [head, ...lines] = text.split('\n').filter(v => (v !== '')).map(v => JSON.parse(v));
    for (const [seconds, code, data] of lines) {
        const at_ms = part.from_ms + Math.round(seconds*1000);
        short_ms += Math.min(at_ms - ms, wait_ms);
        ms = at_ms;
        events.push({ms, short_ms, code, text: data});
    }
    return markRaw({part: part.part, cols: head.width, rows: head.height, events});
}

export default cast_part;
