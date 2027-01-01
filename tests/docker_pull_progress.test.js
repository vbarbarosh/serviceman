const assert = require('assert');
const docker_pull_progress = require('../src/main/src/helpers/docker_pull_progress');
const test = require('node:test');

const MIB = 1024*1024;

// What podman 4.9 draws on a terminal: a layer's size beside its name, the small ones in at once
const PODMAN = [
    'Copying blob 2c8c5e5bbc4e [>-------------] 0.0b / 77.6MiB | 0.0 b/s',
    'Copying blob 7d98d813d54f [>-------------] 0.0b / 10.4MiB | 0.0 b/s',
    'Copying blob da802df85c96 [>-------------] 0.0b / 12.0MiB | 0.0 b/s',
    'Copying blob 4f4fb700ef54 skipped: already exists',
    'Copying blob 7d98d813d54f done   |',
    'Copying blob da802df85c96 done   |',
];

// Its download stood at "0 of ?" to its end: only docker's lines were read
test('how far podman is with an image is told by its bytes', function () {
    const pull = docker_pull_progress('docker.io/library/php:8.4-cli');
    assert.strictEqual(pull.read('Getting image source signatures'), false);
    assert.strictEqual(pull.status(), null, 'nothing is known before a layer is named');
    assert.deepStrictEqual(PODMAN.map(v => pull.read(v)), PODMAN.map(() => true));
    assert.strictEqual(pull.read('Copying blob 2c8c5e5bbc4e [=====>--------] 38.8MiB / 77.6MiB | 9.1 MiB/s'), true);

    // By its layers it would be 88%, with four tenths of it still to come
    const half = pull.status();
    assert.deepStrictEqual([half.layers, half.pulled, half.bytes, half.bytes_done], [4, 3, 100*MIB, Math.round(61.2*MIB)]);
    assert.deepStrictEqual([half.text, half.ratio.toFixed(3)], ['Downloading docker.io/library/php:8.4-cli — 61%', '0.612']);

    // All of it is in: podman unpacks it then, its config is no layer, and its other lines are for a person
    assert.strictEqual(pull.read('Copying blob 2c8c5e5bbc4e done   |'), true);
    assert.strictEqual(pull.read('Copying config 0b68d5fc1c done   |'), true);
    assert.strictEqual(pull.read('Writing manifest to image destination'), false);
    const last = pull.status();
    assert.deepStrictEqual([last.text, last.ratio, last.layers, last.pulled, last.bytes_done], ['Unpacking docker.io/library/php:8.4-cli', 1, 4, 4, 100*MIB]);
});

// docker names a layer's size only once that layer begins: of the bytes in all it says nothing
test('how far docker is with an image is told by its layers', function () {
    const pull = docker_pull_progress('demo/shop');
    for (const line of ['a1b2c3d4e5f6: Pulling fs layer', '0f1e2d3c4b5a: Already exists', 'a1b2c3d4e5f6: Downloading [=====>     ]  57.5MB/230MB']) {
        assert.strictEqual(pull.read(line), true, line);
    }
    const now = pull.status();
    assert.deepStrictEqual([now.text, now.ratio, now.layers, now.pulled, now.bytes, now.bytes_done], ['Downloading demo/shop — 63%', 0.625, 2, 1, null, 57500000]);
    assert.strictEqual(pull.read('a1b2c3d4e5f6: error pulling image configuration: no space left on device'), false, 'an error is for a person to read');
});
