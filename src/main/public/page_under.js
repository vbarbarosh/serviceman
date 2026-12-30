import {reactive} from 'vue';

// Who said the trouble that stands now (trouble_say)
let trouble_from = null;

// What is open under a page's list: a thing's own page, or the form that makes a new one. A click
// on a token goes a level in, to /tokens/<id>, and the crumbs and the browser's Back lead out
// again, to the list as it was left.
//
//     at        the steps down from the list, as the address has them after the page's own:
//               ['<id>'], ['new'], ['machines', '<name>'] on a page of several lists; [] on the
//               list itself
//     names     what each of them is called in the crumbs, by its address (key_of): one with no
//               name is the word of a list between, or is still being read
//     titles    what the head calls the ones whose name in the crumbs is too short to stand alone,
//               by its address: Change agency, in the crumbs Change
//     lost      what the address names is not on its list: it went, or the address is wrong
//     trouble   why the list of what the address names could not be read; '' while it can. With
//               lost, what is said of the one lost
//     replaces  true while the address changes in place of the one open, no step to go back
//               through: a form done with, a thing removed or renamed on its own page
//     moved     where each thing renamed on its page is now, by the address it had
//
// The app (serviceman.js) keeps it in the address and draws the crumbs; module-host does the
// same with its own. Whoever opens a thing, a row of data_table or a page's button, says so
// here, and it is drawn in #page-under, in place of the list (under_page).
const page_under = reactive({
    at: [],
    names: {},
    titles: {},
    lost: false,
    trouble: '',
    replaces: false,
    moved: {},
    // A level in: `at`, called `name`
    open: function (at, name) {
        page_under.name_set(at, name);
        page_under.back_to(at);
    },
    // Out to a step before, [] for the list, as a crumb goes, or to what an address says. The
    // address last: what it names may say at once that it is lost (under_page)
    back_to: function (at) {
        page_under.lost = false;
        page_under.replaces = false;
        page_under.at = at;
    },
    // Out to the page whose list it is on, done with: Back does not come in again
    leave: function () {
        if (page_under.at.length > 0) {
            page_under.replace(up_of(page_under.at, page_under.names));
        }
    },
    replace: function (at) {
        page_under.back_to(at);
        page_under.replaces = true;
    },
    // The thing whose page is open has another key now: its page stays, at its new address, once
    // its list says so (data_table), and a Back to the old one leads to the new
    rename: function (key) {
        const at = page_under.at.slice(0, -1).concat([page_under.step_of(key)]);
        if (page_under.is_open(at) === false) {
            page_under.moved[key_of(page_under.at)] = at;
            delete page_under.moved[key_of(at)];
        }
    },
    // The list, once read, has nothing at `at`: a thing renamed on its page is at its new
    // address, with what is open under it; one that went, or never was, the page says so
    miss: function (at) {
        const now = page_under.moved[key_of(at)];
        if (now === undefined) {
            page_under.lost = true;
            return;
        }
        page_under.replace(now.concat(page_under.at.slice(at.length)));
    },
    // Why the list of what the address names could not be read, or '' once it can be, as `who`
    // says it. The last to speak is heard, and nobody else takes its words back: one list may be
    // left only after the next one has said its own
    trouble_say: function (who, text) {
        if ((text === '') && (trouble_from !== who)) {
            return;
        }
        trouble_from = (text === '') ? null : who;
        page_under.trouble = text;
    },
    name_of: function (at) {
        const name = page_under.names[key_of(at)];
        return (name === undefined) ? '' : name;
    },
    name_set: function (at, name, title = '') {
        page_under.names[key_of(at)] = name;
        page_under.titles[key_of(at)] = title;
    },
    name_drop: function (at) {
        delete page_under.names[key_of(at)];
        delete page_under.titles[key_of(at)];
    },
    title_of: function (at) {
        return page_under.titles[key_of(at)] || page_under.name_of(at);
    },
    is_open: function (at) {
        return (at.length === page_under.at.length) && page_under.holds(at);
    },
    // Whether what is open is `at`, or something under it
    holds: function (at) {
        return (at.length <= page_under.at.length) && at.every((v, i) => (v === page_under.at[i]));
    },
    // A thing's step from its key, a number or a name: one called new, or ~new, is not the form
    // of a new one
    step_of: function (key) {
        return /^~*new$/.test(String(key)) ? `~${key}` : String(key);
    },
});

// The page a thing's list is on: the last step before it that has a name, or the page's own list
function up_of(at, names)
{
    for (let i = at.length - 1; i > 0; --i) {
        if (names[key_of(at.slice(0, i))] !== undefined) {
            return at.slice(0, i);
        }
    }
    return [];
}

// The steps as one key, no two alike whatever is in their names
function key_of(at)
{
    return at.map(v => encodeURIComponent(v)).join('/');
}

export default page_under;
