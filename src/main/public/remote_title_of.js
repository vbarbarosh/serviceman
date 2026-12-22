// What a machine is called: its title, or its name; one serviceman does not know, by its name
function remote_title_of(remotes, name)
{
    const found = remotes.find(v => v.name === name);
    return (found === undefined) ? name : (found.title || found.name);
}

export default remote_title_of;
