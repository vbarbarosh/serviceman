// One request to serviceman: its answer; what it refuses is thrown, in its own words
async function control_call(url, method, body)
{
    const answer = await fetch(url, (body === undefined) ? {method, cache: 'no-store'} : {method, body: JSON.stringify(body)});
    const loaded = await answer.json();
    if (answer.ok === false) {
        throw new Error(loaded.error || `serviceman answered ${answer.status}`);
    }
    return loaded;
}

export default control_call;
