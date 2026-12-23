const assert = require('assert');
const component_drive = require('../../../tests/component_drive');
const firewall_serve = require('../server/firewall_serve');
const http = require('http');
const node_module = require('module');
const path = require('path');
const test = require('node:test');
const url = require('url');

const PUBLIC = path.join(__dirname, '..', '..', '..', 'src', 'main', 'public');
const UI = url.pathToFileURL(path.join(__dirname, '..', 'ui')).href;
const EMPTY = {action: 'allow', direction: 'in', port: '', proto: 'tcp', from: '', comment: ''};

// The form imports the host's frame from its own base, '../../step_frame.js', which a browser
// reads at the page's root: here, from serviceman's page
node_module.registerHooks({
    resolve: function (specifier, context, next) {
        if (specifier.startsWith('../../') && (context.parentURL !== undefined) && context.parentURL.startsWith(UI)) {
            return next(url.pathToFileURL(path.join(PUBLIC, specifier.slice('../../'.length))).href, context);
        }
        return next(specifier, context);
    },
});

// What the form shows is what is run: the command under it is ufw with the very words the server
// puts together of the same fields
test('the command shown is the one the machine runs', async function (t) {
    const {base, ran} = await firewall_listen(t);
    const form = await form_of({base});
    const shown = [];
    for (const fields of [
        {port: '22'},
        {action: 'deny', port: '80,443'},
        {action: 'limit', port: '22', proto: 'any'},
        {action: 'reject', direction: 'out', port: '25'},
        {port: '8000:8100', proto: 'udp', from: '10.0.0.0/8'},
        {port: '5432', from: 'fd00::/8', comment: 'db from the lan'},
        {direction: 'out', port: '53', proto: 'any', comment: 'dns'},
    ]) {
        Object.assign(form, EMPTY, fields);
        assert.strictEqual(form.ready, true, form.command);
        shown.push(form.command);
        await form.add();
        assert.strictEqual(form.note, '', form.command);
    }
    assert.deepStrictEqual(shown, [
        'ufw allow 22/tcp',
        'ufw deny 80,443/tcp',
        'ufw limit 22',
        'ufw reject out 25/tcp',
        'ufw allow from 10.0.0.0/8 to any port 8000:8100 proto udp',
        'ufw allow from fd00::/8 to any port 5432 proto tcp comment \'db from the lan\'',
        'ufw allow out from any to any port 53 comment dns',
    ]);
    assert.deepStrictEqual(ran.map(v => `ufw ${v.map(vv => /\s/.test(vv) ? `'${vv}'` : vv).join(' ')}`), shown);
    assert.deepStrictEqual(form.emitted.map(v => [v[0], v[1].installed, v[2]]).slice(0, 3), [['added', true, '22/tcp'], ['added', true, '80,443/tcp'], ['added', true, '22']]);
});

// Said under the box it is typed in, in place of a trip to the machine, for the very values the
// server refuses
test('a value ufw takes no rule from is said at once, and nothing is sent', async function (t) {
    const {base, ran} = await firewall_listen(t);
    const form = await form_of({base});
    form.step = 1;
    assert.deepStrictEqual([form.step_ok, form.port_said], [{ok: false, why: 'The port first'}, ''], 'not in red until something is typed');
    const said = [];
    for (const fields of [{port: '0'}, {port: '70000'}, {port: 'ssh'}, {port: '80,'}, {port: '80,443', proto: 'any'}, {port: '22', from: 'office'}, {port: '22', from: '10.0.0.0/'}, {port: '22', comment: 'ann\'s'}]) {
        Object.assign(form, EMPTY, fields, {note: ''});
        await form.add();
        said.push(`${form.steps[form.step].key}: ${form.note}`);
        const refused = await fetch(`${base}/rules`, {method: 'POST', body: JSON.stringify(Object.assign({}, EMPTY, fields))});
        assert.strictEqual(refused.status, 400, JSON.stringify(fields));
    }
    const [PORT, FROM] = ['port: A number from 1 to 65535, a range like 8000:8100, or a list like 80,443', 'from: An address or a network, like 10.0.0.0/8'];
    assert.deepStrictEqual(said, [PORT, PORT, PORT, PORT, 'port: A range or a list is over tcp or udp: ufw takes no both for them', FROM, FROM, 'from: ufw takes no \' in a comment']);
    assert.deepStrictEqual([ran, form.emitted], [[], []]);
});

test('what the machine refuses is said in the form, which stays as it was typed', async function (t) {
    const {base} = await firewall_listen(t, {ok: true, code: 0, stdout: 'Skipping adding existing rule\n', stderr: ''});
    const form = await form_of({base});
    form.port = '22';
    await form.add();
    assert.deepStrictEqual([form.note, form.busy, form.port, form.emitted], ['ufw has this rule already', false, '22', []]);
});

test('a rule that shuts ssh says so, and one about a port says who holds it', async function () {
    const ports = [{port: 22, proto: 'tcp', held: 'sshd · 812'}, {port: 53, proto: 'udp', held: 'dnsmasq · 90'}, {port: 53, proto: 'tcp', held: 'dnsmasq · 90'}, {port: 631, proto: 'tcp', held: ''}];
    const form = await form_of({ports, stays: 'Its agent dials out.'});
    const closes = [];
    for (const fields of [{action: 'deny', port: '22'}, {action: 'reject', port: '20:25'}, {action: 'deny', port: '80,22', from: '10.0.0.0/8'}, {action: 'deny', port: '22', proto: 'udp'}, {action: 'deny', port: '2222'}, {action: 'deny', direction: 'out', port: '22'}, {action: 'limit', port: '22'}, {action: 'deny', port: ''}]) {
        Object.assign(form, EMPTY, fields);
        closes.push(form.closes_ssh);
    }
    assert.deepStrictEqual(closes, [true, true, true, false, false, false, false, false]);
    Object.assign(form, EMPTY, {action: 'deny', port: '22', from: '10.0.0.0/8'});
    assert.strictEqual(form.closes_said, 'This closes ssh (22) to 10.0.0.0/8, unless a rule before it lets it in. Its agent dials out.');

    const held = [];
    for (const fields of [{port: '22'}, {port: '53', proto: 'any'}, {port: '631'}, {port: '8080'}, {port: '22', direction: 'out'}, {port: '20:25'}, {port: ''}]) {
        Object.assign(form, EMPTY, fields);
        held.push(form.held_said);
    }
    assert.deepStrictEqual(held, ['Held by sshd · 812', 'Held by dnsmasq · 90', 'This machine listens on 631/tcp', 'Nothing on this machine listens on 8080/tcp now', '', '', '']);
    form.ports = [];
    form.port = '8080';
    assert.strictEqual(form.held_said, '', 'nothing is said of ports that were not read');
});

async function form_of(props)
{
    const form = (await import(path.join(__dirname, '..', 'ui', 'firewall_rule_form.js'))).default;
    return component_drive(form, Object.assign({base: '', active: true}, props));
}

// The module's server over a ufw that takes every rule, or says `answer` to it
async function firewall_listen(t, answer)
{
    const ran = [];
    async function run(argv) {
        if (argv[0] === 'status') {
            return {ok: true, code: 0, stdout: 'Status: active\n', stderr: ''};
        }
        if (argv[0] === 'show') {
            return {ok: true, code: 0, stdout: 'Added user rules (see \'ufw status\' for running firewall):\n', stderr: ''};
        }
        ran.push(argv);
        return (answer === undefined) ? {ok: true, code: 0, stdout: 'Rule added\n', stderr: ''} : answer;
    }
    const server = http.createServer(function (req, res) {
        firewall_serve(req, res, {run, tail: req.url});
    });
    await new Promise(v => server.listen(0, '127.0.0.1', v));
    t.after(() => server.close());
    return {base: `http://127.0.0.1:${server.address().port}`, ran};
}
