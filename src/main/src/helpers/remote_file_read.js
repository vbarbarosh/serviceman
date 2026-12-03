const remote_disk = require('./remote_disk');

// A text file of a machine, read whole through its agent, as the File Manager reads one: null
// when it is not there
//
//     file  its path on that machine, from / or from the agent's home
async function remote_file_read(app, remote, file)
{
    const chunks = [];
    try {
        for await (const chunk of remote_disk(app, remote).read(file, null)) {
            chunks.push(chunk);
        }
    }
    catch (error) {
        if (error.code === 'ENOENT') {
            return null;
        }
        throw error;
    }
    return Buffer.concat(chunks).toString('utf8');
}

module.exports = remote_file_read;
