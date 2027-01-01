import clock_of from './clock_of.js';
import github_commit_said from './github_commit_said.js';
import plural from './plural.js';
import refusal_said from './refusal_said.js';

// What the note under a service's head says of its repository on GitHub, or null while nothing
// there waits for a person: its last commit runs here, or GitHub has not been asked yet.
//
//     news      how the service stands with it (service_github_news), null until it is known
//     pressed   how the last Update pressed here went, {done, at, error}: done what serviceman
//               answered, null where it refused, and why; null for no press
//     now       ms
//
//     {tone: 'acc', icon: 'newer', title: '2 commits behind',
//      texts: ['Latest: Time per round', 'Committed: 13:23'],
//      lines: [], error: '', action: 'update', label: 'Update', is_first: true}
//
//     tone       acc, idle, bad or busy; icon newer, done, bad or away
//     lines      the last ones that a version which failed printed
//     error      why the press was refused, while there is still something to take; or ''
//     action     what its button does: 'update' takes the last commit, 'token' asks for a token,
//                'look' asks GitHub again; '' for no button. is_first where it is the thing to do
function service_github_note_said(news, pressed, now)
{
    if (news === null) {
        return null;
    }

    // With no token that GitHub takes, trying a version that failed again only fails at that
    const has_no_token = (news.trouble !== null) && news.trouble.token;
    if ((news.failed !== null) && (has_no_token === false)) {
        const {title} = github_commit_said(news.failed, now);
        return note_of({tone: 'bad', icon: 'bad', title: `Update failed at ${clock_of(news.failed.at, now)}`, texts: [`Commit: ${title}`, refusal_said(news.failed.error)], lines: news.failed.said, action: 'update', label: 'Retry', is_first: true});
    }
    if (news.trouble !== null) {
        return trouble_said(news);
    }

    const {title, made} = github_commit_said(news.last, now);
    if (news.state === 'same') {
        return ((pressed === null) || (pressed.done === null)) ? null : done_said(pressed, title, made, now);
    }
    return note_of(Object.assign(waiting_said(news, title, made), {error: (pressed === null) ? '' : pressed.error}));
}

// A commit there that does not run here
function waiting_said(news, title, made)
{
    const said = {tone: 'acc', icon: 'newer', texts: [`Latest: ${title}`, `Committed: ${made}`], action: 'update', label: 'Update', is_first: true};
    if ((news.state === 'absent') || (news.state === 'older')) {
        return Object.assign(said, {tone: 'idle', title: (news.state === 'absent') ? 'Deployed commit not on GitHub' : 'Ahead of GitHub', is_first: false});
    }
    if (news.state === 'unknown') {
        return Object.assign(said, {title: 'Deployed commit unknown'});
    }
    if (news.state === 'apart') {
        said.texts.push('Update drops local commits');
    }

    // In a folder of a repository they are not counted
    return Object.assign(said, {title: (news.newer === null) ? 'Newer commits' : plural(news.newer, '# commit behind', '# commits behind')});
}

// Its last commit came to run by the press; `taken` is said of an app folder alone, false where
// it ran already
function done_said({done, at}, title, made, now)
{
    const texts = [`Commit: ${title}`, `Committed: ${made}`];
    if (done.taken === false) {
        return note_of({tone: 'idle', icon: 'done', title: 'Up to date', texts});
    }
    if (done.taken !== undefined) {
        texts.push((typeof done.data_files === 'number') ? 'data/ kept, repository data/ skipped' : 'data/ kept');
    }
    return note_of({tone: 'idle', icon: 'done', title: `Updated at ${clock_of(at, now)}`, texts});
}

// GitHub did not say what is there
function trouble_said({trouble, repository, has_token})
{
    if (trouble.token) {
        return note_of({tone: 'busy', icon: 'bad', title: `No access to ${repository}`, texts: [trouble.said], action: 'token', label: has_token ? 'New token…' : 'Token…'});
    }
    return note_of({tone: 'idle', icon: 'away', title: 'GitHub check failed', texts: [trouble.said], action: 'look', label: 'Retry'});
}

function note_of(said)
{
    return Object.assign({texts: [], lines: [], error: '', action: '', label: '', is_first: false}, said);
}

export default service_github_note_said;
