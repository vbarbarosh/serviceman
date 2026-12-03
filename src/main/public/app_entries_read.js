// The files docker compose reads in a folder, in the order it looks for them; the server's
// app_zip_items.js has the same list
const COMPOSE_FILES = ['compose.yaml', 'compose.yml', 'docker-compose.yaml', 'docker-compose.yml'];

// The files of an app, from a zip or a folder picked in the page, judged the same way: what is
// under its one top folder when it has one, and whether that is an app folder at all. What is
// wrong is said as problem, a sentence for the page.
//
//     entries    [{name, dir, link, mode, mtime_s, size, bytes()}], names with / between folders
//     label      what was picked, as the page names it: notes.zip, notes/
//
//     {label, top, files, size, configure, build, run, compose, entries, problem}
//     top        the folder everything is in, 'appdir/', or '' when bin/run or a compose file
//                is at the top
//     files      how many files, folders not counted
//     size       their bytes together
//     configure  whether it has bin/configure
//     build      whether it has bin/build
//     run        whether it has bin/run: an app run as a program
//     compose    the name of its compose file when it has one and no bin/run, the folder of a
//                docker service: compose.yaml, docker-compose.yml; null when it has none
function app_entries_read(label, entries, problem)
{
    const out = {label, top: '', files: 0, size: 0, configure: false, build: false, run: false, compose: null, entries, problem};
    // bin/run or a compose file at the top is an app as it is; one folder holding everything is
    // the app's folder
    const tops = Array.from(new Set(entries.map(v => v.name.slice(0, v.name.indexOf('/') + 1))));
    const at_top = entries.some(v => (v.name === 'bin/run') || COMPOSE_FILES.includes(v.name));
    out.top = ((at_top === false) && (tops.length === 1) && (tops[0] !== '')) ? tops[0] : '';
    const files = entries.filter(v => v.dir === false);
    const names = files.map(v => v.name.slice(out.top.length));
    out.files = names.length;
    out.size = files.reduce((total, v) => total + v.size, 0);
    out.configure = names.includes('bin/configure');
    out.build = names.includes('bin/build');
    out.run = names.includes('bin/run');
    const compose = COMPOSE_FILES.find(v => names.includes(v));
    out.compose = ((out.run === false) && (compose !== undefined)) ? compose : null;
    if ((out.problem === null) && entries.some(v => v.link)) {
        out.problem = `${label} holds links, which are not sent: put the files they point at in their place.`;
    }
    else if ((out.problem === null) && (out.files === 0)) {
        out.problem = `${label} is empty.`;
    }
    else if ((out.problem === null) && (out.run === false) && (out.compose === null)) {
        out.problem = `${label} has no bin/run or compose.yaml, at its top or in its one folder: an app folder starts with one of them.`;
    }
    return out;
}

app_entries_read.COMPOSE_FILES = COMPOSE_FILES;

export default app_entries_read;
