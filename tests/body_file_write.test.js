const assert = require('node:assert');
const body_file_write = require('../src/main/src/body_file_write');
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const stream = require('stream');
const test = require('node:test');
const util = require('util');

// The folder a body is written into goes as soon as the body is refused. One of Node's four
// threads opens the file: all of them are busy here, so the body is cut while the file waits
test('a cut body is refused once its file is closed, and nothing appears later', async function (t) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sm-'));
    t.after(() => fs.rmSync(dir, {recursive: true, force: true}));
    const busy = Array.from({length: 4}, () => util.promisify(crypto.pbkdf2)('x', 'x', 100000, 64, 'sha512'));

    const body = new stream.Readable({read: function () {}});
    const written = body_file_write(body, path.join(dir, 'app.zip'), 1000);
    body.destroy(new Error('terminated'));
    await assert.rejects(written, {message: 'terminated'});

    const left = fs.readdirSync(dir);
    await Promise.all(busy);
    await fs.promises.readdir(dir);
    assert.deepStrictEqual(fs.readdirSync(dir), left);
});
