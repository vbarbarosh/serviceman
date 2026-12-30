import format_ms from './format_ms.js';

// How a thing stands in the head on top, and for how long: "running · 4m". The time is said in its
// largest unit, so the buttons after it do not move as the seconds go; the whole of it is the title
function pill_since(tone, word, ms)
{
    const since = format_ms(ms);
    return {tone, text: `${word} · ${since.split(' ')[0]}`, title: `${word} · ${since}`};
}

export default pill_since;
