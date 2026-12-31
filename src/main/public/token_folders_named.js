// The folders typed for a token, a line each, the empty lines left out
function token_folders_named(text)
{
    return text.split('\n').map(v => v.trim()).filter(v => (v !== ''));
}

export default token_folders_named;
