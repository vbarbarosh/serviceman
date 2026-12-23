// The page's calls to serviceman, answered in a test: each takes the next of `answers`, [status,
// body], in the place of fetch till the test ends. What was asked is the array given back,
// [method, url, body] each, in order.
function asks_taken(t, answers)
{
    const out = [];
    t.mock.method(globalThis, 'fetch', async function (url, options) {
        out.push([options.method, url, JSON.parse(options.body)]);
        const [status, body] = answers.shift();
        return new Response(JSON.stringify(body), {status});
    });
    return out;
}

module.exports = asks_taken;
