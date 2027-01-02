// Why a name takes no call now (app.files_sending): a rename, whose two names are both held until it
// is over, or a zip on its way
//
//     app_taking_said(app, 'notes')
//     'upload in progress' or 'rename in progress'
function app_taking_said(app, name)
{
    return app.apps_renaming.has(name) ? 'rename in progress' : 'upload in progress';
}

module.exports = app_taking_said;
