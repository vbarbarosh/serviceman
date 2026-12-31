// A first line longer than this is cut: it stands beside other words, and may be a whole text
const TITLE_MAX = 100;

// Nearer than this a day and a month say which year is meant; the same day a year ago is not
const NEAR_MS = 360*24*60*60*1000;

// A commit on GitHub in words, {title, made}: its first line, or its first digits where it has
// none, and when it was made: 'committed at 13:23' today, 'committed on 30 Dec at 13:23' another
// day, 'committed on 30 Dec 2024' longer ago.
//
//     commit   {commit, title, at}, as github_commit_last has it
//     now      ms
function github_commit_said(commit, now)
{
    const first = commit.title.trim();
    const title = (first === '') ? commit.commit.slice(0, 7) : first;
    return {title: (title.length > TITLE_MAX) ? `${title.slice(0, TITLE_MAX - 1).trimEnd()}…` : title, made: made_said(commit.at, now)};
}

function made_said(at, now)
{
    const date = new Date(at);
    const clock = date.toTimeString().slice(0, 5);
    if (date.toDateString() === new Date(now).toDateString()) {
        return `committed at ${clock}`;
    }
    const day = `${date.getDate()} ${date.toLocaleString('en', {month: 'short'})}`;
    return (Math.abs(now - date.getTime()) < NEAR_MS) ? `committed on ${day} at ${clock}` : `committed on ${day} ${date.getFullYear()}`;
}

export default github_commit_said;
