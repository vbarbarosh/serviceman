// Where a machine's Files answer: what is in its folders, and what is done there; '' for no machine
function remote_fs_base(name)
{
    return (name === '') ? '' : `/api/v1/remotes/${encodeURIComponent(name)}/fs`;
}

export default remote_fs_base;
