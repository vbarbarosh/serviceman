// A moment of a recording, or how long it is, as a player says it: 0:07, 12:40, 3:02:11
function format_playtime(ms)
{
    const seconds = Math.floor(ms/1000);
    const minutes = Math.floor(seconds/60);
    const rest = String(seconds % 60).padStart(2, '0');
    return (minutes < 60) ? `${minutes}:${rest}` : `${Math.floor(minutes/60)}:${String(minutes % 60).padStart(2, '0')}:${rest}`;
}

export default format_playtime;
