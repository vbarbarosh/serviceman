// The names of the boards an app is on, in the config's order, [] for none
function app_boards_of(app, service)
{
    return app.config.boards.filter(v => v.apps.includes(service.name)).map(v => v.name);
}

module.exports = app_boards_of;
