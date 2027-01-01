// The machines a token reaches, in words: all machines, no machines, or their names
function token_machines_said(token)
{
    if (token.remotes.includes('*')) {
        return 'all machines';
    }
    return (token.remotes.length === 0) ? 'no machines' : token.remotes.join(', ');
}

export default token_machines_said;
