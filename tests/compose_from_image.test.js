const assert = require('assert');
const test = require('node:test');

// New service, Docker image, writes the image as a folder: what `docker run` was given, as
// compose.yaml says it, the variables in env, data/ for what it keeps
test('a docker image is written as its folder: compose.yaml, env and data/', async function () {
    const compose_from_image = (await import('../src/main/public/compose_from_image.js')).default;
    const model = {name: 'grafana', image: 'grafana/grafana:11.2.0', port: '3000', init: true, network: '', env: [{name: 'GF_SERVER_ROOT_URL', value: 'https://grafana.example.com'}, {name: '', value: 'dropped'}], volumes: [{source: '', target: '/var/lib/grafana', readonly: false}]};
    assert.deepStrictEqual(compose_from_image(model), [
        {path: 'compose.yaml', text: 'services:\n  grafana:\n    image: "grafana/grafana:11.2.0"\n    init: true\n    ports:\n      - "127.0.0.1::3000"\n    env_file: env\n    volumes:\n      - "./data/var-lib-grafana:/var/lib/grafana"\n'},
        {path: 'env', text: 'GF_SERVER_ROOT_URL="https://grafana.example.com"\n'},
        {path: 'data', dir: true},
        {path: 'data/var-lib-grafana', dir: true},
    ]);
});

test('a folder written from an image keeps its values as typed, its network and its volumes', async function () {
    const compose_from_image = (await import('../src/main/public/compose_from_image.js')).default;
    const files = compose_from_image({name: 'web', image: 'nginx', port: '80', init: false, network: 'shared', env: [{name: 'NOTE', value: 'it\'s "$HOME" # kept\\\nnext'}], volumes: [{source: 'web-cache', target: '/cache', readonly: false}, {source: '/srv/site', target: '/usr/share/nginx/html', readonly: true}]});
    assert.strictEqual(files[0].text, 'services:\n  web:\n    image: "nginx"\n    ports:\n      - "127.0.0.1::80"\n    env_file: env\n    volumes:\n      - "web-cache:/cache"\n      - "/srv/site:/usr/share/nginx/html:ro"\n    networks:\n      - "shared"\nnetworks:\n  "shared":\n    external: true\nvolumes:\n  "web-cache":\n    name: "web-cache"\n', 'no init when the image is pid 1 itself; a network of its own; a volume by its own name');
    assert.strictEqual(files[1].text, 'NOTE="it\'s \\"$$HOME\\" # kept\\\\\\nnext"\n', 'read back by compose as typed');
    assert.deepStrictEqual(files.slice(2), [{path: 'data', dir: true}], 'no folder for what it does not keep');
    const host = compose_from_image({name: 'dns', image: 'coredns/coredns', port: '8053', init: true, network: 'host', env: [], volumes: []});
    assert.deepStrictEqual(host.map(v => v.path), ['compose.yaml', 'data'], 'no env when there are no variables');
    assert.ok(host[0].text.includes('    network_mode: host\n'));
});
