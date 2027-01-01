// The title of a remote or a service as the line under its name: '' where it has none, and where
// it only says the name again, in capitals or with other marks between its words.
//
//     title_line_of({name: 'vps1', title: 'VPS in Helsinki'})    // 'VPS in Helsinki'
//     title_line_of({name: 'my-shop', title: 'My shop'})         // ''
function title_line_of(thing)
{
    const title = thing.title || '';
    return (letters_of(title) === letters_of(thing.name)) ? '' : title;
}

function letters_of(text)
{
    return text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
}

export default title_line_of;
