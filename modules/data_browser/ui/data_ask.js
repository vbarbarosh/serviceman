// The module's API, asked under the base its host gives it: what it answers, or what it refused,
// thrown with the answer, which says more of a change refused for another hand's (`changed`).
//
//     await data_ask('/api/v1/databases/postgresql-1/shop/browse', 'GET', 'document?collection=orders')
//     await data_ask(base, 'POST', 'documents/delete', {collection: 'orders', id: {id: 7}})
async function data_ask(base, method, door, body)
{
    const answer = await fetch(`${base}/${door}`, {method, cache: 'no-store', body: (body === undefined) ? undefined : JSON.stringify(body)});
    const out = await answer.json().catch(() => ({}));
    if (answer.ok === false) {
        throw Object.assign(new Error(out.error || `serviceman answered ${answer.status}`), {answer: out});
    }
    return out;
}

export default data_ask;
