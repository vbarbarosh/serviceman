import app_files_put from './app_files_put.js';

// An app of files, sent to be one of that name, or the new version of the one that has it: what
// serviceman answers, {made, address, public, files, bytes}, or an Error whose words are for the page.
//
//     given   as app_files_pick gives it: a .zip or an .html page as {file}, or {folder}
async function app_page_put(name, given)
{
    return app_files_put(`/api/v1/apps/${encodeURIComponent(name)}`, given);
}

export default app_page_put;
