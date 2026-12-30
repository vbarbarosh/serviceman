import format_ms from './format_ms.js';

const TEN_MINUTES_MS = 600000;

// A length of time in two units at the most, and no `0s`: `22m` for format_ms's `22m 41s`, `6d 18h`
// for its `6d 18h 22m`; under ten minutes with the seconds, and a few seconds to the tenth, 2.1s
function format_ms_short(ms)
{
    if ((ms >= 1000) && (ms < 9950)) {
        return `${(ms/1000).toFixed(1).replace('.0', '')}s`;
    }
    const units = format_ms(ms).split(' ').slice(0, 2);
    return units.filter(v => (units.length === 1) || (v !== '0s') && ((ms < TEN_MINUTES_MS) || (v.endsWith('s') === false))).join(' ');
}

export default format_ms_short;
