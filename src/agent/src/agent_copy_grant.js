const agent_fs_path = require('./agent_fs_path');
const fs = require('fs');

const RE_ID = /^[0-9a-f]{16}$/;
const RE_SECRET = /^[0-9a-f]{64}$/;

// What serviceman opened for the copies under way: {<id>: {secret, path, box, link, stream, bytes}}
const grants = new Map();

// Opens one file or one folder of this machine to the machine it is being copied to, whose agent
// then reads it straight from here (agent_peer_copy): under an id and a secret of that copy's
// own, for whoever names both, and nothing outside that path. This machine's peer port is
// reached by every device of the tailnet, and the token its peers ask with opens more than one
// copy needs.
//
//     link      the link it was given over, serviceman's word being good while it stands
//     params    {id, secret, path}, or {id, secret, box}: a folder a container writes, or a
//               docker volume by its name, read whole and as root (agent_box_tar_get)
//
// It ends when serviceman says the copy is over (`end`), when that link does (`link_end`), when
// it is given again, and with this process, where alone it is kept; a stream open under it is
// cut then. `path` is kept as it really is now, its links followed: another folder put under
// that name later is not the one that was opened.
function agent_copy_grant(link, params)
{
    const id = String(params.id);
    if (RE_ID.test(id) === false) {
        throw new Error('a copy is opened under an id of 16 letters and digits');
    }
    if (RE_SECRET.test(String(params.secret)) === false) {
        throw new Error('a copy is opened with a secret of its own, 64 letters and digits');
    }
    if ((typeof params.box === 'string') && (params.box !== '')) {
        agent_copy_grant.end(id);
        grants.set(id, {secret: params.secret, path: null, box: params.box, link, stream: null, bytes: 0});
        return {};
    }
    if ((typeof params.path !== 'string') || (params.path === '')) {
        throw new Error('a copy opens a file or a folder, and none was named');
    }
    const real = fs.realpathSync(agent_fs_path(params.path));
    agent_copy_grant.end(id);
    grants.set(id, {secret: params.secret, path: real, box: null, link, stream: null, bytes: 0});
    return {};
}

agent_copy_grant.of = function (id) {
    return grants.has(id) ? grants.get(id) : null;
};

// The copy is over: how many bytes went for it, null for one that was not open
agent_copy_grant.end = function (id) {
    const grant = agent_copy_grant.of(id);
    if (grant === null) {
        return {bytes: null};
    }
    grants.delete(id);
    if (grant.stream !== null) {
        grant.stream.destroy();
    }
    return {bytes: grant.bytes};
};

agent_copy_grant.link_end = function (link) {
    for (const [id, grant] of Array.from(grants)) {
        if (grant.link === link) {
            agent_copy_grant.end(id);
        }
    }
};

module.exports = agent_copy_grant;
