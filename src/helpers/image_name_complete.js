// An image named by what it is: a digest, or an id of 64 digits
const RE_ID = /^(sha256:)?[0-9a-f]{64}$/;

// An image's name as the engine that is handed it finds it (`engine`, agent_engine_read; docker when
// it is not said). Docker reads a short name from its own registry; podman looks for one only
// where the machine's registries.conf says, and most say nowhere, so to podman it goes whole:
//
//     node:26-alpine           docker.io/library/node:26-alpine
//     grafana/grafana          docker.io/grafana/grafana
//     ghcr.io/example/app:1    the same: what stands before the first slash is a registry when
//     localhost/app            it has a dot or a colon or is localhost, as docker reads it
function image_name_complete(image, engine)
{
    if ((engine === undefined) || (engine.name !== 'podman') || RE_ID.test(image)) {
        return image;
    }
    const at = image.indexOf('/');
    if (at === -1) {
        return `docker.io/library/${image}`;
    }
    const first = image.slice(0, at);
    return (/[.:]/.test(first) || (first === 'localhost')) ? image : `docker.io/${image}`;
}

module.exports = image_name_complete;
