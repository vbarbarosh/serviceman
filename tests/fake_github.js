// GitHub stood in for, for a serviceman that runs in a process of its own under test: loaded ahead
// of it (node --require), it has fetch ask the server FAKE_GITHUB_URL names for whatever is at
// https://github.com, and at its API. Nothing leaves the computer the tests run on.
const fetch_before = globalThis.fetch;

globalThis.fetch = function (address, options) {
    return fetch_before(String(address).replace(/^https:\/\/(api\.)?github\.com/, process.env.FAKE_GITHUB_URL), options);
};
