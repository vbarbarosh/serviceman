// The remotes a token reaches, in words: all remotes, no remotes, or their names
function token_machines_said(token)
{
    if (token.remotes.includes('*')) {
        return 'all remotes';
    }
    return (token.remotes.length === 0) ? 'no remotes' : token.remotes.join(', ');
}

export default token_machines_said;
