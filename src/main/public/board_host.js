import app_host_of from './app_host_of.js';

// Where a board answers unless its own `port` says another, as the config takes it
const PORT_DEFAULT = 3000;

// Where `name`, a board's own or an app's on it, opens in a browser on a machine the board is
// published on: "apps.localhost:3000"
function board_host(board, name)
{
    return app_host_of(name, `localhost:${(board.port === undefined) ? PORT_DEFAULT : board.port}`);
}

export default board_host;
