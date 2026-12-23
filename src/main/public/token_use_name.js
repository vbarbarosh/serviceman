import token_use_did from './token_use_did.js';

// A use of a token as one line of text names it: Make the folder: ~/notes/2026
function token_use_name(use)
{
    return (use.what === '') ? token_use_did(use) : `${token_use_did(use)}: ${use.what}`;
}

export default token_use_name;
