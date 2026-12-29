const assert = require('assert');
const docker_lines_in_order = require('../src/main/src/helpers/docker_lines_in_order');
const test = require('node:test');

test('a container\'s lines come in the order it printed them, whichever stream each went to', function () {
    const stdout = [
        '2026-01-02T03:04:05.100000000Z reading the settings',
        '2026-01-02T03:04:05.300000000Z 10%',
        '20%',
        '2026-01-02T03:04:05.500000000Z ',
    ].join('\n');
    const stderr = [
        '2026-01-02T03:04:05.200000000Z settings.json is missing',
        '2026-01-02T03:04:05.400000000Z   at start (/app/server.js:3)',
    ].join('\n');
    assert.deepStrictEqual(docker_lines_in_order({stdout, stderr}), [
        'reading the settings',
        'settings.json is missing',
        '10%',
        '20%',
        '  at start (/app/server.js:3)',
        '',
    ]);

    // Of one moment, and with no time at all, they stay as they came: stdout first
    const at = '2026-01-02T03:04:05.100000000+02:00';
    assert.deepStrictEqual(docker_lines_in_order({stdout: `${at} a\n${at} b`, stderr: `${at} c`}), ['a', 'b', 'c']);
    assert.deepStrictEqual(docker_lines_in_order({stdout: 'one\ntwo', stderr: 'three'}), ['one', 'two', 'three']);
    assert.deepStrictEqual(docker_lines_in_order({stdout: '', stderr: ''}), ['', '']);
});
