// The service as the config has it now. Whoever waited for one, a visitor for its start or a start for
// the work on its folder, may hold the object of a definition replaced meanwhile: by a save, or by a
// move, which gave it another machine. What is asked of the old one reaches nothing any more. The one
// given, where the config has none of that name.
function service_now(app, service)
{
    const found = app.service_by_name[service.name];
    return (found === undefined) ? service : found;
}

module.exports = service_now;
