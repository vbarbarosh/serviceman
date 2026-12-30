// One request to serviceman: its answer, or an Error whose words are for the page to show as they
// are: what serviceman refused it for, its status where it gave no words, or that none answered.
// The Error of an answer has its status as well.
async function control_call(url, method, body)
{
    let answer;

    try {
        answer = await fetch(url, (body === undefined) ? {method, cache: 'no-store'} : {method, body: JSON.stringify(body)});
    }
    catch {
        // Asked to change something, it may have done it and gone before it could say so
        throw new Error((method === 'GET') ? 'serviceman is not answering' : 'the answer never came back');
    }

    // Not JSON: a proxy in front of serviceman answered in its place
    const loaded = await answer.json().catch(() => null);
    if (answer.ok === false) {
        throw Object.assign(new Error(((loaded === null) ? '' : loaded.error) || `serviceman answered ${answer.status}`), {status: answer.status});
    }
    if (loaded === null) {
        throw new Error('what answered is not serviceman');
    }
    return loaded;
}

export default control_call;
