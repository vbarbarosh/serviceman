// The agent's own user, as it names it: by number (program_user)
const RE_USER_OWN = /^\d+:\d+$/;

// Whether the container found on a machine is what the definition of its service makes there now. Most of
// that is in the container's label, the hash of the definition (docker_spec_hash), and all of it for a
// docker service. Three things of a program are not: the folder it runs in, who it runs as, and whether its
// secrets are mounted, which they are from the first one to the last. Those are read off the container
// itself: in the hash they would make every container there is an old one.
//
//     wanted  {spec}, and for a program {spec, has_secrets, user, folder} (container_wanted)
//     found   the container (container_from_inspect)
function container_fits(wanted, found)
{
    const is_spec_same = (found.spec === wanted.spec);
    if (wanted.folder === undefined) {
        return is_spec_same;
    }
    return is_spec_same
        && (found.has_secrets === wanted.has_secrets)
        && runs_as(wanted.user, found.user)
        && runs_in(wanted.folder, found.folder);
}

function runs_as(wanted, user)
{
    return (wanted === null) ? RE_USER_OWN.test(user) : (user === wanted);
}

// An engine whose containers run in a machine of its own may say the folder with the way there before it
function runs_in(wanted, folder)
{
    return (folder !== null) && folder.endsWith(wanted);
}

module.exports = container_fits;
