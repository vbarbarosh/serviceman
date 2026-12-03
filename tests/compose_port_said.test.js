const assert = require('assert');
const test = require('node:test');

// The New service form reads the port inside from the compose file picked, as a person reads it
test('the port inside a compose file publishes, as the form reads it', async function () {
    const compose_port_said = (await import('../src/main/public/compose_port_said.js')).default;
    assert.strictEqual(compose_port_said(compose_with('    ports:\n      - "127.0.0.1:18080:80"')), 80, 'a fixed address and port');
    assert.strictEqual(compose_port_said(compose_with('    ports:\n      - 8080:3000')), 3000, 'a port on every address');
    assert.strictEqual(compose_port_said(compose_with('    ports:\n      - "127.0.0.1::8080"')), 8080, 'one docker picks');
    assert.strictEqual(compose_port_said(compose_with('    ports:\n      - "80/tcp"')), 80, 'the port alone');
    assert.strictEqual(compose_port_said(compose_with('    ports: ["127.0.0.1::5000"]')), 5000, 'in brackets');
    assert.strictEqual(compose_port_said(compose_with('    ports:\n      - target: 9000\n        published: 19000')), 9000, 'the long form');
    assert.strictEqual(compose_port_said(compose_with('    expose:\n      - 80')), null, 'expose publishes nothing');
    assert.strictEqual(compose_port_said('services:\n  db:\n    image: postgres\n  web:\n    image: nginx\n    ports:\n      - "127.0.0.1::80"\n'), 80, 'the service that publishes, not the first');
    assert.strictEqual(compose_port_said(''), null);
});

// A compose file of one service, with its ports written as given
function compose_with(ports)
{
    return `services:\n  web:\n    image: docker.io/traefik/whoami\n${ports}\n`;
}
