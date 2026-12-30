// The one of two phrases that fits a count, `#` in it the count: plural(2, '# start', '# starts')
function plural(count, one, many)
{
    return ((count === 1) ? one : many).replace('#', count);
}

export default plural;
