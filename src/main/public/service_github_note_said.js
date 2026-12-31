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
//     {tone: 'acc', icon: 'newer', title: '2 newer commits on GitHub',
//      text: 'The last one: Time per round, committed at 13:23 to you/notes',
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
        return note_of({tone: 'bad', icon: 'bad', title: `Not updated at ${clock_of(news.failed.at, now)}: ${title}`, text: refusal_said(news.failed.error), lines: news.failed.said, action: 'update', label: 'Try again', is_first: true});
    }
    if (news.trouble !== null) {
        return trouble_said(news);
    }

    const {title, made} = github_commit_said(news.last, now);
    const where = (news.last.folder === '') ? news.repository : `${news.repository}, in ${news.last.folder}`;
    const made_there = `${made} to ${where}`;
    if (news.state === 'same') {
        return ((pressed === null) || (pressed.done === null)) ? null : done_said(pressed, title, made_there, now);
    }
    return note_of(Object.assign(waiting_said(news, title, made_there), {error: (pressed === null) ? '' : pressed.error}));
}

// A commit there that does not run here
function waiting_said(news, title, made)
{
    if ((news.state === 'absent') || (news.state === 'older')) {
        const how = (news.state === 'absent') ? 'What runs here is not on GitHub' : 'What runs here is ahead of GitHub';
        return {tone: 'idle', icon: 'newer', title: how, text: `The last commit there: ${title}, ${made}`, action: 'update', label: 'Take that one'};
    }
    if (news.state === 'unknown') {
        return {tone: 'acc', icon: 'newer', title: `The last commit on GitHub: ${title}`, text: `${capital(made)}. Which one runs here is not known: Update takes this one.`, action: 'update', label: 'Update', is_first: true};
    }

    // In a folder of a repository they are not counted
    const count = (news.newer === null) ? 'Newer commits on GitHub' : plural(news.newer, '1 newer commit on GitHub', '# newer commits on GitHub');
    const last = (news.newer === 1) ? `${title}, ${made}` : `The last one: ${title}, ${made}`;
    const text = (news.state === 'apart') ? `${last}. What runs here has commits that it has not: Update leaves them out.` : last;
    return {tone: 'acc', icon: 'newer', title: count, text, action: 'update', label: 'Update', is_first: true};
}

// Its last commit came to run by the press; `taken` is said of an app folder alone, false where
// it ran already
function done_said({done, at}, title, made, now)
{
    if (done.taken === false) {
        return note_of({tone: 'idle', icon: 'done', title: 'Nothing newer on GitHub', text: `${title}, ${made}, runs here already`});
    }
    const kept = (typeof done.data_files === 'number') ? 'Its data/ is as it was, and the one in the repository was left out.' : 'Its data/ is as it was.';
    const text = (done.taken === undefined) ? `${title}, ${made}` : `${title}, ${made}. ${kept}`;
    return note_of({tone: 'idle', icon: 'done', title: `Updated at ${clock_of(at, now)}`, text});
}

// GitHub did not say what is there
function trouble_said({trouble, repository, has_token})
{
    if (trouble.token) {
        return note_of({tone: 'busy', icon: 'bad', title: `GitHub does not show ${repository} to serviceman`, text: trouble.said, action: 'token', label: has_token ? 'New token…' : 'Token…'});
    }
    return note_of({tone: 'idle', icon: 'away', title: 'What is on GitHub now is not known', text: trouble.said, action: 'look', label: 'Look again'});
}

function note_of(said)
{
    return Object.assign({lines: [], error: '', action: '', label: '', is_first: false}, said);
}

function capital(text)
{
    return text.slice(0, 1).toUpperCase() + text.slice(1);
}

export default service_github_note_said;
