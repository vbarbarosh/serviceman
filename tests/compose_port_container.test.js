const assert = require('assert');
const compose_port_container = require('../src/helpers/compose_port_container');
const test = require('node:test');

const WEB = {Name: 'echo-web-1', Service: 'web', State: 'running', Publishers: [{URL: '127.0.0.1', TargetPort: 80, PublishedPort: 18080, Protocol: 'tcp'}]};
const DB = {Name: 'echo-db-1', Service: 'db', State: 'running', Publishers: [{URL: '', TargetPort: 5432, PublishedPort: 0, Protocol: 'tcp'}]};

test('the container that publishes the port is found, as compose prints it a line each or as one array', function () {
    for (const text of [`${JSON.stringify(DB)}\n${JSON.stringify(WEB)}\n`, JSON.stringify([DB, WEB])]) {
        assert.deepStrictEqual(compose_port_container(text, 80), {container: 'echo-web-1', upstream: {host: '127.0.0.1', port: 18080}, ports: ['web 80 at 127.0.0.1:18080']});
    }
});

test('a port published on every address is reached on the loopback; one on another address there', function () {
    const every = Object.assign({}, WEB, {Publishers: [{URL: '0.0.0.0', TargetPort: 80, PublishedPort: 8080, Protocol: 'tcp'}, {URL: '::', TargetPort: 80, PublishedPort: 8080, Protocol: 'tcp'}]});
    assert.deepStrictEqual(compose_port_container(JSON.stringify(every), 80).upstream, {host: '127.0.0.1', port: 8080});
    const tailnet = Object.assign({}, WEB, {Publishers: [{URL: '100.64.0.20', TargetPort: 80, PublishedPort: 8080, Protocol: 'tcp'}]});
    assert.deepStrictEqual(compose_port_container(JSON.stringify(tailnet), 80).upstream, {host: '100.64.0.20', port: 8080});
});

test('none that publishes the port, an exposed port alone, or nothing running: no container, and what it publishes', function () {
    assert.deepStrictEqual(compose_port_container(JSON.stringify(WEB), 8080), {container: null, upstream: null, ports: ['web 80 at 127.0.0.1:18080']});
    assert.deepStrictEqual(compose_port_container(JSON.stringify(DB), 5432), {container: null, upstream: null, ports: []});
    assert.deepStrictEqual(compose_port_container('', 80), {container: null, upstream: null, ports: []});
});
