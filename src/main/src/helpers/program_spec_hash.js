const crypto = require('crypto');

const HASH_LENGTH = 12;

// What a program is started with, as its config says it: a new value means the start its machine
// kept is of another definition. A machine's door starts a sleeping program again from that kept
// start only while the two agree; otherwise serviceman starts it, from the config as it is now.
function program_spec_hash(service)
{
    const spec = {
        command: service.command,
        argv: service.argv,
        cwd: service.cwd,
        port: service.port,
        env: service.env,
        databases: service.databases,
        folders: service.folders,
    };
    return crypto.createHash('sha1').update(JSON.stringify(spec)).digest('hex').slice(0, HASH_LENGTH);
}

module.exports = program_spec_hash;
