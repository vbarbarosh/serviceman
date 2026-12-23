// The folders a machine's agent reads, written whole: [{path, service}], service null for the
// folder's own name. Answers with null, or with what went wrong.
async function log_folders_write(remote, dirs)
{
    try {
        const answer = await fetch(`/api/v1/remotes/${encodeURIComponent(remote)}/logs`, {method: 'PUT', body: JSON.stringify({dirs})});
        if (answer.ok) {
            return null;
        }
        const {error} = await answer.json().catch(() => ({}));
        return error || `serviceman answered ${answer.status}`;
    }
    catch {
        return 'the answer never came back: the page says what landed within a second';
    }
}

export default log_folders_write;
