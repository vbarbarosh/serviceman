const http = require('http');

// A stream another machine's agent asked for and does not get: a status, and why in words
function agent_stream_refuse(socket, status, reason)
{
    const body = Buffer.from(reason);
    socket.end(`HTTP/1.1 ${status} ${http.STATUS_CODES[status]}\r\ncontent-type: text/plain; charset=utf-8\r\ncontent-length: ${body.length}\r\nconnection: close\r\n\r\n${reason}`);
}

module.exports = agent_stream_refuse;
