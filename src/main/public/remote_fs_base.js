// Where a remote's Files answer: what is in its folders, and what is done there; '' for no remote
function remote_fs_base(name)
{
    return (name === '') ? '' : `/api/v1/remotes/${encodeURIComponent(name)}/fs`;
}

export default remote_fs_base;
