// A size in a few characters: "2 TB", "160 GB", "8 GB", "6.2 GB", "512 MB"
function size_short(bytes)
{
    const gb = bytes/(1024*1024*1024);
    if (gb >= 1024) {
        return `${Number((gb/1024).toFixed((gb >= 10240) ? 0 : 1))} TB`;
    }
    if (gb >= 1) {
        return `${Number(gb.toFixed((gb >= 10) ? 0 : 1))} GB`;
    }
    return `${Math.round(bytes/(1024*1024))} MB`;
}

export default size_short;
