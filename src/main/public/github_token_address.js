// The name GitHub takes for a token has 40 characters at the most
const NAME_MAX = 40;

// GitHub's form for a new token, filled in as far as an address can: its name, what it is for,
// whose repositories it reads, a year, and Contents: Read-only. Which repository it reads is picked
// there by hand.
//
//     given   what the address of the repository names (github_address_parse)
//     now     ms: the day is in the name, as GitHub refuses a second token of one name
function github_token_address(given, now)
{
    const day = new Date(now).toISOString().slice(0, 10);
    const repo = given.repo.slice(0, NAME_MAX - `serviceman  ${day}`.length);
    const params = new URLSearchParams({
        name: `serviceman ${repo} ${day}`,
        description: `serviceman takes the new versions of ${given.owner}/${given.repo} with it`,
        target_name: given.owner,
        expires_in: '366',
        contents: 'read',
    });
    return `https://github.com/settings/personal-access-tokens/new?${params}`;
}

export default github_token_address;
