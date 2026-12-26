const assert = require('assert');
const component_drive = require('./component_drive');
const path = require('path');
const test = require('node:test');

const TOKEN = '0123456789abcdef0123456789abcdef';

// The line asks for the status, which a token without that right is refused: a good token looked
// like a broken one. The refusal names the token, a token nobody knows is asked for one.
test('the line that checks a new token comes with the answer a good one gets', async function () {
    const {default: token_made} = await import(path.join(__dirname, '..', 'src', 'main', 'public', 'token_made.js'));
    function check_says(rights) {
        return component_drive(token_made, {label: 'Nightly build', token: TOKEN, rights, port: 3001}).check_says;
    }
    assert.strictEqual(check_says(['status', 'versions']), 'It answers with the status.');
    assert.strictEqual(check_says(['versions']), 'It has no right to the status, so a good one is answered: the token "Nightly build" may not read the status. A wrong one: the control door wants a token.');
});
