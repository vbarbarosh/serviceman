import file_is_page from './file_is_page.js';
import zip_blob from './zip_blob.js';
import zip_entries from './zip_entries.js';

// An app's files, on their way to serviceman as one zip: what it answers, or an Error whose words are
// for the page to show and whose `said` is the lines a new version that failed printed. A folder is
// zipped here, a page as the index.html of an app of its own, and a zip goes as it is once its list of
// files reads; one that does not is said with its own name.
//
//     url     where they go: /api/v1/apps/<name>, /api/v1/services/<name>/zip
//     given   as app_files_pick gives it: {file} or {folder}
async function app_files_put(url, given)
{
    const answer = await fetch(url, {method: 'PUT', body: await body_of(given)});
    const said = await answer.json().catch(() => ({}));
    if (answer.ok === false) {
        throw Object.assign(new Error(said.error || `serviceman answered ${answer.status}`), {said: said.said || []});
    }
    return said;
}

async function body_of(given)
{
    if (given.folder !== undefined) {
        if (given.folder.length === 0) {
            throw new Error('The folder is empty.');
        }
        return zip_blob(given.folder);
    }
    if (file_is_page(given.file)) {
        return zip_blob([{path: 'index.html', file: given.file}]);
    }
    try {
        await zip_entries(given.file);
    }
    catch (error) {
        throw new Error(`${given.file.name}: ${error.message}.`);
    }
    return given.file;
}

export default app_files_put;
