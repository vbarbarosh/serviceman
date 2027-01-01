const assert = require('assert');
const child_process = require('child_process');
const fs = require('fs');
const kvm_stand_in = require('./kvm_stand_in');
const os = require('os');
const path = require('path');
const test = require('node:test');
const timers = require('timers/promises');

const SERVERMON = path.join(__dirname, '..', 'src', 'servermon', 'servermon.js');

// How often servermon writes a line here
const LINE_MS = 200;

// What servermon says of a machine's video cards, in every line. The cards are folders that stand for
// /sys, as each driver has its own there (kvm_stand_in), and nvidia-smi is a script: no card of this
// computer is looked at. Each runs a servermon of its own, all at once.
test.describe('servermon says how busy the video cards are', {concurrency: true}, function () {
    // AMD's driver says the share itself: each line has what the card said since the line before
    test('a card of AMD\'s is said in every line, by its slot', async function () {
        await servermon_run(async function (machine) {
            machine.card_add('card1', '0000:c4:00.0', {'gpu_busy_percent': '34\n'});
            machine.card_add('renderD128', '0000:c4:00.0', {});
            machine.card_add('card1-HDMI-A-1', '0000:c4:00.0', {});
            assert.deepStrictEqual(await machine.gpus_wait(v => (v[0].busy !== null)), [{name: '0000:c4:00.0', busy: 34}], 'one card, and neither its other node nor its screen');
            machine.file_write('/sys/devices/0000:c4:00.0/gpu_busy_percent', '100\n');
            await machine.gpus_wait(v => (v[0].busy === 100));
            const reads = machine.reads().length;
            await machine.lines_wait(10);
            assert.ok(machine.reads().length - reads >= 5, `it never sleeps, and was asked ${machine.reads().length - reads} times in ten lines`);
        });
    });

    // A machine with no card, and one whose card says nothing of its load, a virtual one's or nouveau's
    test('a machine whose card says nothing has none in its lines', async function () {
        await servermon_run(async function (machine) {
            assert.deepStrictEqual(await machine.gpus_wait(() => true), []);
            machine.card_add('card0', '0000:00:02.0', {});
            await machine.lines_wait(3);
            assert.deepStrictEqual(machine.line_last().gpus, []);
        });
    });

    // Asking a card wakes it: one that sleeps is busy with nothing, and its file is not touched
    test('a card that sleeps is said to do nothing, and is not asked', async function () {
        await servermon_run(async function (machine) {
            machine.card_add('card0', '0000:03:00.0', {'gpu_busy_percent': '71\n', 'power/runtime_status': 'suspended\n', 'power/control': 'auto\n', 'power/autosuspend_delay_ms': '5000\n'});
            assert.deepStrictEqual(await machine.gpus_wait(v => (v.length > 0)), [{name: '0000:03:00.0', busy: 0}]);
            await machine.lines_wait(4);
            assert.deepStrictEqual(machine.reads(), [], 'its share was never read');
            machine.file_write('/sys/devices/0000:03:00.0/power/runtime_status', 'active\n');
            await machine.gpus_wait(v => (v[0].busy === 71));
        });
    });

    // The kernel puts a card to sleep once nothing touched it for its delay, and up to a quarter more: a
    // read every line would keep it awake for ever
    test('a card that may sleep is left alone for as long as it takes to fall asleep', async function () {
        await servermon_run(async function (machine) {
            machine.card_add('card0', '0000:03:00.0', {'gpu_busy_percent': '12\n', 'power/runtime_status': 'active\n', 'power/control': 'auto\n', 'power/autosuspend_delay_ms': '1200\n'});
            await machine.gpus_wait(v => (v[0].busy === 12));
            await machine.until(() => (machine.reads().length >= 3));
            const times = machine.reads().map(v => v.at);
            assert.ok((times[1] - times[0] > 1490) && (times[2] - times[1] > 1490), `read ${times[1] - times[0]} and ${times[2] - times[1]} ms apart`);
            assert.ok(machine.lines().filter(v => (v.gpus.length > 0)).slice(2).every(v => (v.gpus[0].busy === 12)), 'the lines between say what it said last');
        });
    });

    // i915 and xe count how long the card stood idle: what is left of the time was work. A card of several
    // parts is as busy as the busiest
    test('a card of Intel\'s is said by the time it did not stand idle', async function () {
        await servermon_run(async function (machine) {
            machine.card_add('card0', '0000:00:02.0', {}, {'power/rc6_residency_ms': '5000\n'});
            await machine.gpus_wait(v => (v.length > 0) && (v[0].busy === 100));
            let idle = 5000;
            const clock = setInterval(function () {
                idle += 1000;
                machine.file_write('/sys/class/drm/card0/power/rc6_residency_ms', `${idle}\n`);
            }, 20);
            try {
                await machine.gpus_wait(v => (v[0].busy === 0));
            }
            finally {
                clearInterval(clock);
            }
            await machine.lines_wait(2);
            machine.file_write('/sys/class/drm/card0/power/rc6_residency_ms', '7\n');
            await machine.gpus_wait(v => (v[0].busy === null), 'a count that went back says nothing');
            await machine.gpus_wait(v => (v[0].busy === 100));
        });
    });

    test('a card of Intel\'s in parts is as busy as the busiest, and one not counted is none', async function () {
        await servermon_run(async function (machine) {
            machine.card_add('card0', '0000:00:02.0', {'tile0/gt0/gtidle/idle_residency_ms': '0\n', 'tile0/gt1/gtidle/idle_residency_ms': '0\n'});
            await machine.gpus_wait(v => (v.length > 0));
            await machine.lines_wait(3);
            assert.ok(machine.lines().slice(-3).every(v => (v.gpus[0].busy === null)), 'none of its times is counted');
            let idle = 1000;
            const clock = setInterval(function () {
                idle += 1000;
                machine.file_write('/sys/devices/0000:00:02.0/tile0/gt1/gtidle/idle_residency_ms', `${idle}\n`);
            }, 20);
            try {
                await machine.gpus_wait(v => (v[0].busy === 0));
                machine.file_write('/sys/devices/0000:00:02.0/tile0/gt0/gtidle/idle_residency_ms', '1000\n');
                await machine.gpus_wait(v => (v[0].busy === 100));
            }
            finally {
                clearInterval(clock);
            }
        });
    });

    // Its count may stand still while it sleeps: reckoned from before that, it would wake up as if it had worked
    // all the while
    test('a card of Intel\'s that slept starts its count anew', async function () {
        await servermon_run(async function (machine) {
            machine.card_add('card0', '0000:00:02.0', {'power/runtime_status': 'active\n'}, {'power/rc6_residency_ms': '5000\n'});
            await machine.gpus_wait(v => (v.length > 0) && (v[0].busy === 100));
            machine.file_write('/sys/devices/0000:00:02.0/power/runtime_status', 'suspended\n');
            await machine.gpus_wait(v => (v[0].busy === 0));
            const from = machine.lines().length;
            machine.file_write('/sys/devices/0000:00:02.0/power/runtime_status', 'active\n');

            function said() {
                return machine.lines().slice(from).map(v => v.gpus[0].busy);
            }

            await machine.until(() => said().includes(100), 'busy again');
            assert.strictEqual(said().find(v => (v !== 0)), null, `it said ${said()}`);
        });
    });

    // A card that hangs never answers: its lines say so, and the machine's numbers go on
    test('a card that hangs holds no line back', async function () {
        await servermon_run(async function (machine) {
            const file = path.join(machine.root, 'sys/devices/0000:03:00.0/gpu_busy_percent');
            machine.card_add('card0', '0000:03:00.0', {'gpu_busy_percent': '34\n'});
            await machine.gpus_wait(v => (v.length > 0) && (v[0].busy === 34));

            // A pipe nobody writes into never answers
            child_process.execFileSync('mkfifo', [`${file}.new`]);
            fs.renameSync(`${file}.new`, file);
            await machine.gpus_wait(v => (v[0].busy === null), 'the answer it owes');
            await machine.lines_wait(3);
            const reads = machine.reads().length;
            await machine.lines_wait(6);
            assert.ok(machine.lines().slice(-5).every(v => (v.gpus[0].busy === null) && (v.mem_total > 0)));
            assert.strictEqual(machine.reads().length, reads, 'and it is not asked again on top');
        });
    });

    // Only a program rests for as long as it ran fifty times over: a file costs nothing while it is waited for
    test('a card slow to answer is asked again with the next line', async function () {
        await servermon_run(async function (machine) {
            const file = path.join(machine.root, 'sys/devices/0000:03:00.0/gpu_busy_percent');
            machine.card_add('card0', '0000:03:00.0', {});
            child_process.execFileSync('mkfifo', [file]);

            // A pipe is read to its end only while nobody opens it again: each answer has a pipe of its own, the
            // next one in its place from the moment it is read
            const slow = child_process.spawn('sh', ['-c', 'while :; do { mkfifo "$0.new"; mv "$0.new" "$0"; sleep 0.1; echo 34; } > "$0"; done', file], {stdio: 'ignore'});
            try {
                await machine.gpus_wait(v => (v.length > 0) && (v[0].busy === 34));
                const reads = machine.reads().length;
                await machine.lines_wait(10);
                assert.ok(machine.reads().length - reads >= 3, `asked ${machine.reads().length - reads} times in ten lines`);
            }
            finally {
                slow.kill('SIGKILL');
            }
        });
    });

    // NVIDIA's driver tells its own program. A card no program has open does nothing, and is not woken up to
    // say so
    test('a card of NVIDIA\'s is asked through nvidia-smi, while a program has it open', async function () {
        await servermon_run(async function (machine) {
            machine.nvidia_add('0000:01:00.0');
            machine.smi_write('echo 57');
            assert.deepStrictEqual(await machine.gpus_wait(v => (v.length > 0)), [{name: '0000:01:00.0', busy: 0}]);
            await machine.lines_wait(4);
            assert.deepStrictEqual(machine.smi_runs(), [], 'nobody has it open: not asked');

            machine.file_write('/sys/module/nvidia/refcnt', '3\n');
            await machine.gpus_wait(v => (v[0].busy === 57));
            assert.strictEqual(machine.smi_runs()[0].line, '--id=0000:01:00.0 --query-gpu=utilization.gpu --format=csv,noheader,nounits');
            fs.rmSync(path.join(machine.root, 'sys/module/nvidia/refcnt'));
            machine.smi_write('echo 58');
            await machine.gpus_wait(v => (v[0].busy === 58), 'a kernel that does not count who has it open');
            machine.smi_write('echo "[N/A]"');
            await machine.gpus_wait(v => (v[0].busy === null), 'a card that does not say it');
            machine.smi_write('echo 12; exit 15');
            await machine.lines_wait(4);
            assert.strictEqual(machine.line_last().gpus[0].busy, null, 'a card that fell off its bus');
            machine.smi_write('echo 8');
            await machine.gpus_wait(v => (v[0].busy === 8));

            machine.file_write('/sys/devices/0000:01:00.0/power/runtime_status', 'suspended\n');
            await machine.gpus_wait(v => (v[0].busy === 0));
            await machine.lines_wait(3);
            const runs = machine.smi_runs().length;
            await machine.lines_wait(4);
            assert.strictEqual(machine.smi_runs().length, runs, 'asleep: not asked');
        });
    });

    // It may run for a fiftieth of the time at most: after half a second it is left alone for 25. And a
    // laptop's card, which its driver lets sleep, for the 11 that takes
    test('nvidia-smi is asked as rarely as it is slow, and as a card that may sleep needs', async function () {
        await Promise.all([servermon_run(async function (machine) {
            machine.nvidia_add('0000:01:00.0', {refcnt: 3});
            machine.smi_write('sleep 0.5; echo 90');
            await machine.gpus_wait(v => (v.length > 0) && (v[0].busy === 90));
            assert.ok(machine.lines().some(v => (v.gpus.length > 0) && (v.gpus[0].busy === null)), 'null while the answer is due');
            await timers.setTimeout(3000);
            assert.strictEqual(machine.smi_runs().length, 1);
            assert.strictEqual(machine.line_last().gpus[0].busy, 90);
        }), servermon_run(async function (machine) {
            machine.nvidia_add('0000:01:00.0', {refcnt: 3, control: 'auto'});
            machine.smi_write('echo 41');
            await machine.gpus_wait(v => (v.length > 0) && (v[0].busy === 41));
            await timers.setTimeout(5000);
            assert.strictEqual(machine.smi_runs().length, 1);
        })]);
    });

    // A laptop: Intel's card for the screen and NVIDIA's beside it, and a program that is not there
    test('each of a machine\'s cards has its own number, and one whose program is missing has none', async function () {
        await servermon_run(async function (machine) {
            machine.card_add('card0', '0000:00:02.0', {}, {'power/rc6_residency_ms': '5000\n'});
            machine.card_add('card1', '0000:01:00.0', {});
            machine.nvidia_add('0000:01:00.0', {refcnt: 3});
            await machine.gpus_wait(v => (v.length === 2) && (v[0].busy === 100));
            assert.deepStrictEqual(machine.line_last().gpus, [{name: '0000:00:02.0', busy: 100}, {name: '0000:01:00.0', busy: null}]);
        });
    });
});

// servermon at work on a machine that is a folder, while `walk` changes it and reads the lines
async function servermon_run(walk)
{
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'serviceman-gpus-'));
    const machine = machine_make(dir);
    const env = Object.assign({}, process.env, kvm_stand_in('', machine.root), {
        DIR: path.join(dir, 'lines'),
        INTERVAL: String(LINE_MS/1000),
        PATH: `${path.join(dir, 'bin')}:${process.env.PATH}`,
        SERVICEMAN_TEST_CARD_READS: path.join(dir, 'reads.txt'),
    });
    const child = child_process.spawn(process.execPath, [SERVERMON], {env, stdio: ['ignore', 'ignore', 'pipe']});
    let stderr = '';
    child.stderr.on('data', function (chunk) {
        stderr += chunk;
    });
    try {
        await walk(machine);
    }
    catch (error) {
        throw new Error(`${error.message}\nservermon said: ${stderr}\nits last line: ${JSON.stringify(machine.line_last())}`, {cause: error});
    }
    finally {
        child.kill('SIGKILL');
        fs.rmSync(dir, {recursive: true, force: true, maxRetries: 5});
    }
}

function machine_make(dir)
{
    const root = path.join(dir, 'root');
    fs.mkdirSync(path.join(dir, 'bin'));
    fs.mkdirSync(path.join(root, 'sys/class/drm'), {recursive: true});
    const out = {
        root,
        // Written whole beside it and put in its place, as the kernel never shows half a number
        file_write: function (file, text) {
            const at = path.join(root, file);
            fs.mkdirSync(path.dirname(at), {recursive: true});
            fs.writeFileSync(`${at}.new`, text);
            fs.renameSync(`${at}.new`, at);
        },
        // A card: what its driver has in the folder of the device, and in the card's own
        card_add: function (name, slot, device_files, card_files = {}) {
            fs.mkdirSync(path.join(root, 'sys/devices', slot), {recursive: true});
            for (const [file, text] of Object.entries(device_files)) {
                out.file_write(`/sys/devices/${slot}/${file}`, text);
            }
            const card = path.join(root, 'sys/devices', slot, 'drm', name);
            fs.mkdirSync(card, {recursive: true});
            fs.symlinkSync(path.join(root, 'sys/devices', slot), path.join(card, 'device'));
            for (const [file, text] of Object.entries(card_files)) {
                fs.mkdirSync(path.dirname(path.join(card, file)), {recursive: true});
                fs.writeFileSync(path.join(card, file), text);
            }
            fs.symlinkSync(card, path.join(root, 'sys/class/drm', name));
        },
        // Its module is held by the two over it, and by each program that has the card open
        nvidia_add: function (slot, {refcnt = 2, control = 'on'} = {}) {
            out.file_write(`/sys/devices/${slot}/power/runtime_status`, 'active\n');
            out.file_write(`/sys/devices/${slot}/power/control`, `${control}\n`);
            out.file_write('/sys/module/nvidia/refcnt', `${refcnt}\n`);
            for (const name of ['nvidia_modeset', 'nvidia_uvm']) {
                out.file_write(`/sys/module/nvidia/holders/${name}/refcnt`, '0\n');
            }
            fs.mkdirSync(path.join(root, 'sys/bus/pci/drivers/nvidia/module'), {recursive: true});
            fs.symlinkSync(path.join(root, 'sys/devices', slot), path.join(root, 'sys/bus/pci/drivers/nvidia', slot));
        },
        smi_write: function (line) {
            const at = path.join(dir, 'bin/nvidia-smi');
            fs.writeFileSync(`${at}.new`, `#!/bin/sh\necho "$*" >> ${path.join(dir, 'smi.txt')}\n${line}\n`, {mode: 0o755});
            fs.renameSync(`${at}.new`, at);
        },
        smi_runs: () => lines_read(path.join(dir, 'smi.txt')).map(v => ({line: v})),
        reads: () => lines_read(path.join(dir, 'reads.txt')).map(v => ({at: Number(v.split(' ')[0]), file: v.split(' ')[1]})),
        lines: () => days_read(path.join(dir, 'lines')).map(v => JSON.parse(v)),
        line_last: () => out.lines().pop(),
        until: async function (is_so, what) {
            const end = Date.now() + 40000;
            while (is_so() === false) {
                assert.ok(Date.now() < end, `never: ${what || is_so}`);
                await timers.setTimeout(20);
            }
        },
        // That many lines more than there are now
        lines_wait: async function (count) {
            const more = out.lines().length + count;
            await out.until(() => (out.lines().length >= more), `${count} lines more`);
        },
        // The cards of the first line from now on that are as asked
        gpus_wait: async function (is_so, what) {
            const from = Math.max(0, out.lines().length - 1);
            let found;
            await out.until(function () {
                found = out.lines().slice(from).map(v => v.gpus).find(v => ((v.length > 0) || (is_so.length === 0)) && is_so(v));
                return (found !== undefined);
            }, what || is_so);
            return found;
        },
    };
    return out;
}

// The lines written whole; the last may still be on its way
function lines_read(file)
{
    if (fs.existsSync(file) === false) {
        return [];
    }
    return fs.readFileSync(file, 'utf8').split('\n').slice(0, -1);
}

function days_read(dir)
{
    const names = fs.existsSync(dir) ? fs.readdirSync(dir).sort() : [];
    return names.flatMap(v => lines_read(path.join(dir, v)));
}
