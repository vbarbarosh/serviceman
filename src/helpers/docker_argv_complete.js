const image_name_complete = require('./image_name_complete');

// A docker command line as the engine that runs it takes it (`engine`, agent_engine_read). Everything
// but two things is the same for podman:
//
// - the image a `pull` or an `image inspect` ends with goes by the name podman finds it under; once
//   it holds an image, it finds it by its short name too;
// - a `stop` of a container that is not there any more is no failure, since it is stopped: docker
//   says so in words of its own, which whoever asked reads (docker_stop), and podman in others, or
//   not at all when it is told to pass it over.
//
//     docker_argv_complete(['pull', 'node:26-alpine'], {name: 'podman'})
//         -> ['pull', 'docker.io/library/node:26-alpine']
function docker_argv_complete(argv, engine)
{
    if ((argv[0] === 'stop') && (engine.name === 'podman')) {
        return ['stop', '--ignore'].concat(argv.slice(1));
    }
    if ((argv[0] !== 'pull') && ((argv[0] !== 'image') || (argv[1] !== 'inspect'))) {
        return argv;
    }
    return argv.slice(0, -1).concat([image_name_complete(argv[argv.length - 1], engine)]);
}

module.exports = docker_argv_complete;
