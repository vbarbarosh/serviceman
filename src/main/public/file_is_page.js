// Whether a file is a page of its own, to be an app alone: 2.html, notes.htm
function file_is_page(file)
{
    return /\.html?$/i.test(file.name);
}

export default file_is_page;
