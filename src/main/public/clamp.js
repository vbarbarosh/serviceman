// A value held between two bounds
function clamp(min, max, value)
{
    return Math.max(min, Math.min(max, value));
}

export default clamp;
