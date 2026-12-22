// The machines a token reaches, in words: every machine, no machine, or their names
function token_machines_said(token)
{
    if (token.remotes.includes('*')) {
        return 'every machine';
    }
    return (token.remotes.length === 0) ? 'no machine' : token.remotes.join(', ');
}

export default token_machines_said;
